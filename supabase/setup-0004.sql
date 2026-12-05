-- Paste into Supabase > SQL Editor > New query > Run.
begin;
-- 0004 — Delivery zones, customers, orders, payments, payment events.
-- Payment status and fulfilment status are separate columns on purpose.

-- ---------------------------------------------------------------------------
-- Delivery zones
-- ---------------------------------------------------------------------------
create table public.delivery_zones (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,           -- shown to customers, e.g. "Jos North"
  state      text not null,
  fee_kobo   int  not null check (fee_kobo >= 0),
  is_active  boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger delivery_zones_updated_at before update on public.delivery_zones
  for each row execute function public.set_updated_at();

insert into public.delivery_zones (name, state, fee_kobo, sort_order) values
  ('Jos North', 'Plateau', 200000, 0),
  ('Jos South', 'Plateau', 200000, 1)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Customers (guest checkout: one row per email)
-- ---------------------------------------------------------------------------
create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email = lower(email)),
  first_name text not null,
  last_name  text not null,
  phone      text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create sequence public.order_number_seq start 1001;

create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  order_number      text not null unique default ('JAS-' || nextval('public.order_number_seq')),
  customer_id       uuid not null references public.customers (id),
  -- contact + address snapshot at time of order
  email             text not null,
  first_name        text not null,
  last_name         text not null,
  phone             text not null,
  state             text not null,
  city              text not null,
  address           text not null,
  delivery_notes    text,
  delivery_zone_id  uuid references public.delivery_zones (id) on delete set null,
  delivery_zone_name text not null,
  -- money (kobo), all computed on the server
  subtotal_kobo     int not null check (subtotal_kobo >= 0),
  delivery_fee_kobo int not null check (delivery_fee_kobo >= 0),
  discount_kobo     int not null default 0 check (discount_kobo >= 0),
  total_kobo        int not null check (total_kobo = subtotal_kobo + delivery_fee_kobo - discount_kobo and total_kobo > 0),
  currency          text not null default 'NGN' check (currency = 'NGN'),
  payment_status    text not null default 'pending'
                    check (payment_status in ('pending', 'successful', 'failed', 'abandoned', 'refunded')),
  status            text not null default 'pending_payment'
                    check (status in ('pending_payment', 'paid', 'processing', 'ready_for_dispatch',
                                      'shipped', 'delivered', 'cancelled', 'refunded')),
  payment_reference text unique,
  paid_at           timestamptz,
  stock_committed   boolean not null default false,
  needs_attention   text,                  -- e.g. paid but stock ran out — admin must act
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index orders_created_idx        on public.orders (created_at desc);
create index orders_status_idx         on public.orders (status);
create index orders_payment_status_idx on public.orders (payment_status);
create index orders_customer_idx       on public.orders (customer_id);
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders (id) on delete cascade,
  variant_id      uuid references public.product_variants (id) on delete set null,
  -- historical snapshot: later product edits never change past orders
  product_name    text not null,
  variant_name    text not null,
  sku             text not null,
  unit_price_kobo int  not null check (unit_price_kobo > 0),
  quantity        int  not null check (quantity > 0),
  line_total_kobo int  not null check (line_total_kobo = unit_price_kobo * quantity)
);
create index order_items_order_idx on public.order_items (order_id);

alter table public.inventory_movements
  add constraint inventory_movements_order_fk
  foreign key (order_id) references public.orders (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Payments + raw provider events (for idempotency and reconciliation)
-- ---------------------------------------------------------------------------
create table public.payments (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders (id) on delete cascade,
  provider         text not null default 'paystack',
  reference        text not null unique,
  amount_kobo      int  not null check (amount_kobo > 0),
  currency         text not null default 'NGN',
  status           text not null default 'pending'
                   check (status in ('pending', 'successful', 'failed', 'abandoned', 'refunded')),
  channel          text,
  gateway_response text,
  paid_at          timestamptz,
  verified_at      timestamptz,
  raw              jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

create table public.payment_events (
  id           uuid primary key default gen_random_uuid(),
  provider     text not null default 'paystack',
  event_key    text not null unique,   -- provider event + transaction id; duplicate webhooks are no-ops
  event_type   text not null,
  reference    text,
  payload      jsonb not null,
  processed_at timestamptz,
  error        text,
  created_at   timestamptz not null default now()
);
create index payment_events_reference_idx on public.payment_events (reference);

-- ---------------------------------------------------------------------------
-- settle_successful_payment: the ONE place an order becomes paid.
-- Idempotent (safe for both the redirect and the webhook to call), checks the
-- amount, and commits stock atomically. If stock ran out while the customer was
-- paying, the order is still marked paid but flagged for a refund — never oversold.
-- ---------------------------------------------------------------------------
create or replace function public.settle_successful_payment(
  p_reference   text,
  p_amount_kobo int,
  p_currency    text,
  p_channel     text,
  p_paid_at     timestamptz,
  p_raw         jsonb
) returns text           -- 'settled' | 'already_settled' | 'amount_mismatch' | 'not_found'
language plpgsql security definer set search_path = public as $$
declare
  o       public.orders%rowtype;
  item    record;
  short   text := null;
begin
  select * into o from public.orders where payment_reference = p_reference for update;
  if not found then
    return 'not_found';
  end if;

  if o.payment_status = 'successful' then
    return 'already_settled';
  end if;

  if p_amount_kobo <> o.total_kobo or p_currency <> o.currency then
    update public.payments
       set raw = p_raw, verified_at = now(),
           gateway_response = format('Amount mismatch: paid %s %s, expected %s %s',
                                     p_amount_kobo, p_currency, o.total_kobo, o.currency)
     where reference = p_reference;
    update public.orders
       set needs_attention = format('Payment amount mismatch (paid %s kobo, expected %s)', p_amount_kobo, o.total_kobo)
     where id = o.id;
    return 'amount_mismatch';
  end if;

  update public.payments
     set status = 'successful', channel = p_channel, paid_at = p_paid_at,
         verified_at = now(), raw = p_raw
   where reference = p_reference;

  -- Lock the variants and check every line before touching any stock.
  for item in
    select oi.variant_id, oi.quantity, oi.variant_name, v.stock
      from public.order_items oi
      join public.product_variants v on v.id = oi.variant_id
     where oi.order_id = o.id
     order by oi.variant_id
       for update of v
  loop
    if item.stock < item.quantity then
      short := coalesce(short || '; ', '') || format('%s: ordered %s, only %s left', item.variant_name, item.quantity, item.stock);
    end if;
  end loop;

  if short is null then
    for item in select variant_id, quantity from public.order_items where order_id = o.id and variant_id is not null loop
      perform public.adjust_stock(item.variant_id, -item.quantity, 'sale', o.order_number, o.id);
    end loop;
  end if;

  update public.orders
     set payment_status  = 'successful',
         status          = 'paid',
         paid_at         = p_paid_at,
         stock_committed = (short is null),
         needs_attention = case when short is null then needs_attention
                                else 'PAID BUT OUT OF STOCK — refund or restock: ' || short end
   where id = o.id;

  return 'settled';
end $$;
revoke execute on function public.settle_successful_payment from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS: customers/orders/payments are server-only (secret key) + admin read.
-- ---------------------------------------------------------------------------
alter table public.delivery_zones  enable row level security;
alter table public.customers       enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.payments        enable row level security;
alter table public.payment_events  enable row level security;

create policy "public read active zones" on public.delivery_zones
  for select to anon, authenticated using (is_active or public.is_admin());
create policy "admins read customers"   on public.customers      for select to authenticated using (public.is_admin());
create policy "admins read orders"      on public.orders         for select to authenticated using (public.is_admin());
create policy "admins read order items" on public.order_items    for select to authenticated using (public.is_admin());
create policy "admins read payments"    on public.payments       for select to authenticated using (public.is_admin());
create policy "admins read events"      on public.payment_events for select to authenticated using (public.is_admin('admin'));

-- Grants (this project does not auto-grant).
grant select on public.delivery_zones to anon, authenticated;
grant select on public.customers, public.orders, public.order_items, public.payments, public.payment_events
  to authenticated;
grant all on public.delivery_zones, public.customers, public.orders, public.order_items,
             public.payments, public.payment_events to service_role;
grant usage, select on sequence public.order_number_seq to service_role;
grant execute on function public.settle_successful_payment(text, int, text, text, timestamptz, jsonb) to service_role;
insert into public._migrations (name) values ('0004_orders_payments.sql');
commit;
