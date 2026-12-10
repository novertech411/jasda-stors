-- 0011: customer insights + marketing consent.
--   * customers: email OR phone (walk-ins may have only a phone), normalised phone key for
--     recognising returning customers, first-touch "how did you hear about us", self-reported
--     prior purchase.
--   * orders: per-order snapshot of heard_about / intended_use / self-reported first purchase.
--   * customer_consents: append-only consent ledger (marketing, replenishment) with timestamps,
--     source and privacy-notice version. Current state = latest row per kind.
--   * resolve_customer(): one place that finds-or-creates a customer by email, then phone.
--   * record_consents(): writes consent rows only when the state actually changes.
--   * record_manual_sale(): same signature; now uses resolve_customer and accepts the new answers.
--   * customer_summary view: per-customer totals for segmentation (service_role only).

-- ---------------------------------------------------------------------------
-- Allowed answers (kept in one place)
-- ---------------------------------------------------------------------------
create or replace function public.normalize_ng_phone(p text)
returns text language sql immutable as $$
  select case
    when d is null or d = '' then null
    when d like '234%' then d
    when d like '0%' and length(d) = 11 then '234' || substr(d, 2)
    when length(d) = 10 and d ~ '^[789]' then '234' || d
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) s
$$;

-- ---------------------------------------------------------------------------
-- customers
-- ---------------------------------------------------------------------------
alter table public.customers alter column email drop not null;
alter table public.customers alter column last_name drop not null;
alter table public.customers alter column phone drop not null;
alter table public.customers
  add constraint customers_email_or_phone check (email is not null or phone is not null);

alter table public.customers
  add column phone_key text generated always as (public.normalize_ng_phone(phone)) stored,
  add column heard_about text
    check (heard_about in ('instagram', 'facebook', 'whatsapp', 'tiktok', 'referral', 'google', 'other')),
  add column self_reported_prior_purchase boolean;

create index customers_phone_key_idx on public.customers (phone_key);

comment on column public.customers.heard_about is 'First answer to "How did you hear about JASDA?" (first touch; never overwritten)';
comment on column public.customers.self_reported_prior_purchase is 'Customer said they bought from JASDA before (e.g. via WhatsApp before the website)';

-- ---------------------------------------------------------------------------
-- orders: per-order answers (snapshot)
-- ---------------------------------------------------------------------------
alter table public.orders
  add column heard_about text
    check (heard_about in ('instagram', 'facebook', 'whatsapp', 'tiktok', 'referral', 'google', 'other')),
  add column intended_use text check (intended_use in ('hair', 'skin', 'both', 'other')),
  add column self_reported_first_purchase boolean;

-- ---------------------------------------------------------------------------
-- consent ledger
-- ---------------------------------------------------------------------------
create table public.customer_consents (
  id             uuid primary key default gen_random_uuid(),
  customer_id    uuid not null references public.customers (id) on delete cascade,
  kind           text not null check (kind in ('marketing', 'replenishment')),
  granted        boolean not null,
  source         text not null check (source in ('checkout', 'manual_sale', 'admin', 'customer_request')),
  order_id       uuid references public.orders (id) on delete set null,
  notice_version text,
  recorded_by    uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index customer_consents_customer_idx on public.customer_consents (customer_id, kind, created_at desc);

alter table public.customer_consents enable row level security;
create policy "admins read consents" on public.customer_consents
  for select to authenticated using (public.is_admin());
grant select on public.customer_consents to authenticated;
grant all on public.customer_consents to service_role;

-- ---------------------------------------------------------------------------
-- resolve_customer: find by email, else by phone, else create. Returns null if
-- neither email nor phone is given (anonymous walk-in).
--   * Email match wins. A phone match is reused only if that record has no email
--     yet, or no email was given now (never merge two different emails).
--   * Names/phone update to the latest non-empty values; heard_about and
--     self_reported_prior_purchase keep the FIRST answer.
-- ---------------------------------------------------------------------------
create or replace function public.resolve_customer(
  p_email                 text,
  p_phone                 text,
  p_first_name            text,
  p_last_name             text,
  p_heard_about           text,
  p_said_bought_before    boolean
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e   text := nullif(lower(trim(p_email)), '');
  ph  text := nullif(trim(p_phone), '');
  pk  text := public.normalize_ng_phone(p_phone);
  fn  text := nullif(trim(p_first_name), '');
  ln  text := nullif(trim(p_last_name), '');
  ha  text := nullif(trim(p_heard_about), '');
  cid uuid;
begin
  if e is null and pk is null then return null; end if;
  if ha is not null and ha not in ('instagram', 'facebook', 'whatsapp', 'tiktok', 'referral', 'google', 'other') then
    raise exception 'BAD_HEARD_ABOUT';
  end if;

  if e is not null then
    select id into cid from public.customers where email = e for update;
  end if;

  if cid is null and pk is not null then
    select id into cid from public.customers
     where phone_key = pk and (email is null or e is null)
     order by (email is null) desc, updated_at desc
     limit 1
     for update;
  end if;

  if cid is null then
    insert into public.customers (email, first_name, last_name, phone, heard_about, self_reported_prior_purchase)
    values (e, coalesce(fn, 'Walk-in'), ln, ph, ha, p_said_bought_before)
    on conflict (email) do update set phone = coalesce(excluded.phone, customers.phone)
    returning id into cid;
    -- on conflict path (concurrent insert of same email) falls through to the update below
  end if;

  update public.customers set
    email      = coalesce(email, e),
    first_name = coalesce(fn, first_name),
    last_name  = coalesce(ln, last_name),
    phone      = coalesce(ph, phone),
    heard_about = coalesce(heard_about, ha),
    self_reported_prior_purchase = coalesce(self_reported_prior_purchase, p_said_bought_before)
  where id = cid;

  return cid;
end $$;

-- ---------------------------------------------------------------------------
-- record_consents: pass true/false to set, null to leave unchanged.
-- A row is written only when there is no previous state or the state changes.
-- (Checkout passes true for a ticked box and null for an unticked one: an
--  unticked box is "no answer", not a withdrawal.)
-- ---------------------------------------------------------------------------
create or replace function public.record_consents(
  p_customer_id    uuid,
  p_order_id       uuid,
  p_marketing      boolean,
  p_replenishment  boolean,
  p_source         text,
  p_notice_version text,
  p_actor          uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  k       text;
  wanted  boolean;
  current boolean;
begin
  if p_customer_id is null then return; end if;
  foreach k in array array['marketing', 'replenishment'] loop
    wanted := case k when 'marketing' then p_marketing else p_replenishment end;
    continue when wanted is null;
    select granted into current from public.customer_consents
     where customer_id = p_customer_id and kind = k
     order by created_at desc, id desc limit 1;
    if current is distinct from wanted then
      insert into public.customer_consents (customer_id, kind, granted, source, order_id, notice_version, recorded_by)
      values (p_customer_id, k, wanted, p_source, p_order_id, nullif(trim(p_notice_version), ''), p_actor);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- record_manual_sale: same signature as 0008. New optional keys in p_customer:
--   heard_about, intended_use, first_purchase (bool, self-reported),
--   consent_marketing (bool), consent_replenishment (bool), notice_version (text)
-- A customer record is created/matched when an email OR a phone is given.
-- ---------------------------------------------------------------------------
create or replace function public.record_manual_sale(
  p_items             jsonb,
  p_payment_method    text,
  p_fulfilment        text,
  p_customer          jsonb,
  p_delivery_fee_kobo int,
  p_delivery_zone_id  uuid,
  p_discount_kobo     int,
  p_sold_at           timestamptz,
  p_note              text,
  p_actor             uuid,
  p_actor_email       text
) returns table (order_id uuid, order_number text, payment_reference text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  line        record;
  v           record;
  n_lines     int;
  subtotal    int := 0;
  total       int;
  zone_name   text;
  cust        jsonb := coalesce(p_customer, '{}'::jsonb);
  c_email     text := nullif(lower(trim(cust->>'email')), '');
  c_first     text := nullif(trim(cust->>'first_name'), '');
  c_last      text := nullif(trim(cust->>'last_name'), '');
  c_phone     text := nullif(trim(cust->>'phone'), '');
  c_heard     text := nullif(trim(cust->>'heard_about'), '');
  c_use       text := nullif(trim(cust->>'intended_use'), '');
  c_first_buy boolean := (cust->>'first_purchase')::boolean;
  customer    uuid := null;
  o_id        uuid;
  o_number    text;
  ref         text;
  sold_at     timestamptz := coalesce(p_sold_at, now());
begin
  -- ---- validate arguments -------------------------------------------------
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_SALE';
  end if;
  n_lines := jsonb_array_length(p_items);
  if n_lines > 50 then raise exception 'TOO_MANY_LINES'; end if;
  if (select count(distinct x->>'variant_id') from jsonb_array_elements(p_items) x) <> n_lines then
    raise exception 'DUPLICATE_ITEM';
  end if;
  if p_payment_method not in ('cash', 'bank_transfer', 'pos', 'other') then
    raise exception 'BAD_PAYMENT_METHOD';
  end if;
  if p_fulfilment not in ('collected', 'to_deliver') then raise exception 'BAD_FULFILMENT'; end if;
  if sold_at > now() + interval '5 minutes' then raise exception 'SOLD_AT_IN_FUTURE'; end if;
  if coalesce(p_delivery_fee_kobo, 0) < 0 then raise exception 'BAD_DELIVERY_FEE'; end if;
  if coalesce(p_discount_kobo, 0) < 0 then raise exception 'BAD_DISCOUNT'; end if;
  if c_heard is not null and c_heard not in ('instagram', 'facebook', 'whatsapp', 'tiktok', 'referral', 'google', 'other') then
    raise exception 'BAD_HEARD_ABOUT';
  end if;
  if c_use is not null and c_use not in ('hair', 'skin', 'both', 'other') then
    raise exception 'BAD_INTENDED_USE';
  end if;

  -- ---- lock variants (stable order avoids deadlocks) and price the lines --
  drop table if exists _sale_lines;
  create temporary table _sale_lines (
    variant_id uuid, quantity int, unit_price_kobo int, product_name text, variant_name text, sku text
  ) on commit drop;

  for line in
    select (x->>'variant_id')::uuid as variant_id,
           (x->>'quantity')::int as quantity,
           (x->>'unit_price_kobo')::int as price_override
      from jsonb_array_elements(p_items) x
     order by 1
  loop
    if line.quantity is null or line.quantity < 1 or line.quantity > 10000 then
      raise exception 'BAD_QUANTITY';
    end if;
    if line.price_override is not null and line.price_override <= 0 then raise exception 'BAD_PRICE'; end if;

    select pv.id, pv.name, pv.sku, pv.price_kobo, pv.stock, p.name as product_name
      into v
      from public.product_variants pv
      join public.products p on p.id = pv.product_id
     where pv.id = line.variant_id
       for update of pv;
    if not found then raise exception 'VARIANT_NOT_FOUND'; end if;
    if v.stock < line.quantity then
      raise exception 'INSUFFICIENT_STOCK: % (%): only % left', v.product_name, v.name, v.stock;
    end if;

    insert into _sale_lines values (
      v.id, line.quantity, coalesce(line.price_override, v.price_kobo), v.product_name, v.name, v.sku
    );
    subtotal := subtotal + coalesce(line.price_override, v.price_kobo) * line.quantity;
  end loop;

  total := subtotal + coalesce(p_delivery_fee_kobo, 0) - coalesce(p_discount_kobo, 0);
  if total <= 0 then raise exception 'BAD_DISCOUNT'; end if;

  if p_delivery_zone_id is not null then
    select name into zone_name from public.delivery_zones where id = p_delivery_zone_id;
  end if;
  zone_name := coalesce(zone_name, case when p_fulfilment = 'collected' then 'Collected' else 'Manual delivery' end);

  -- ---- customer: matched/created by email or phone ------------------------
  customer := public.resolve_customer(
    c_email, c_phone, c_first, c_last, c_heard,
    case when c_first_buy is null then null else not c_first_buy end
  );
  if customer is not null and c_first is null then
    -- returning customer recognised by phone/email: use the name we already know
    select first_name, last_name into c_first, c_last from public.customers where id = customer;
  end if;
  c_first := coalesce(c_first, 'Walk-in');

  -- ---- order + items + payment -------------------------------------------
  insert into public.orders (
    customer_id, email, first_name, last_name, phone, state, city, address,
    delivery_zone_id, delivery_zone_name,
    subtotal_kobo, delivery_fee_kobo, discount_kobo, total_kobo,
    payment_status, status, paid_at, stock_committed,
    source, payment_method, recorded_by, admin_note,
    heard_about, intended_use, self_reported_first_purchase
  ) values (
    customer, c_email, c_first, c_last, c_phone,
    nullif(trim(cust->>'state'), ''), nullif(trim(cust->>'city'), ''), nullif(trim(cust->>'address'), ''),
    p_delivery_zone_id, zone_name,
    subtotal, coalesce(p_delivery_fee_kobo, 0), coalesce(p_discount_kobo, 0), total,
    'successful', case when p_fulfilment = 'collected' then 'delivered' else 'paid' end, sold_at, true,
    'manual', p_payment_method, p_actor, nullif(trim(p_note), ''),
    c_heard, c_use, c_first_buy
  )
  returning id, orders.order_number into o_id, o_number;

  ref := o_number || '-M' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  update public.orders set payment_reference = ref where id = o_id;

  insert into public.order_items (order_id, variant_id, product_name, variant_name, sku, unit_price_kobo, quantity, line_total_kobo)
  select o_id, l.variant_id, l.product_name, l.variant_name, l.sku, l.unit_price_kobo, l.quantity, l.unit_price_kobo * l.quantity
    from _sale_lines l;

  insert into public.payments (order_id, provider, reference, amount_kobo, currency, status, channel, paid_at, verified_at)
  values (o_id, 'manual', ref, total, 'NGN', 'successful', p_payment_method, sold_at, now());

  for line in select l.variant_id, l.quantity from _sale_lines l loop
    perform public.adjust_stock(line.variant_id, -line.quantity, 'sale', o_number, o_id, p_actor);
  end loop;

  -- consent: only ticked boxes are recorded at a sale (true or no answer)
  perform public.record_consents(
    customer, o_id,
    case when (cust->>'consent_marketing')::boolean then true end,
    case when (cust->>'consent_replenishment')::boolean then true end,
    'manual_sale', cust->>'notice_version', p_actor
  );

  insert into public.order_events (order_id, kind, to_value, note, actor, actor_email)
  values (o_id, 'created', 'manual_sale', 'Manual sale recorded (' || p_payment_method || ')', p_actor, p_actor_email);

  return query select o_id, o_number, ref;
end $$;

-- ---------------------------------------------------------------------------
-- customer_summary: one row per customer for segmentation / retention.
-- "Paid" = payment_status 'successful' (refunded orders drop out automatically).
-- ---------------------------------------------------------------------------
create or replace view public.customer_summary as
select
  c.id, c.first_name, c.last_name, c.email, c.phone, c.phone_key,
  c.heard_about, c.self_reported_prior_purchase, c.created_at,
  coalesce(o.paid_orders, 0)        as paid_orders,
  coalesce(o.total_spent_kobo, 0)   as total_spent_kobo,
  o.first_order_at, o.last_order_at,
  o.online_orders, o.manual_orders,
  mk.granted  as marketing_consent,      mk.created_at as marketing_consent_at,
  rp.granted  as replenishment_consent,  rp.created_at as replenishment_consent_at
from public.customers c
left join lateral (
  select count(*)::int as paid_orders,
         sum(total_kobo)::bigint as total_spent_kobo,
         min(paid_at) as first_order_at,
         max(paid_at) as last_order_at,
         count(*) filter (where source = 'online')::int as online_orders,
         count(*) filter (where source = 'manual')::int as manual_orders
    from public.orders where customer_id = c.id and payment_status = 'successful'
) o on true
left join lateral (
  select granted, created_at from public.customer_consents
   where customer_id = c.id and kind = 'marketing' order by created_at desc, id desc limit 1
) mk on true
left join lateral (
  select granted, created_at from public.customer_consents
   where customer_id = c.id and kind = 'replenishment' order by created_at desc, id desc limit 1
) rp on true;

revoke all on public.customer_summary from public, anon, authenticated;
grant select on public.customer_summary to service_role;

-- ---------------------------------------------------------------------------
-- function grants
-- ---------------------------------------------------------------------------
revoke execute on function public.resolve_customer(text, text, text, text, text, boolean) from public, anon, authenticated;
grant  execute on function public.resolve_customer(text, text, text, text, text, boolean) to service_role;
revoke execute on function public.record_consents(uuid, uuid, boolean, boolean, text, text, uuid) from public, anon, authenticated;
grant  execute on function public.record_consents(uuid, uuid, boolean, boolean, text, text, uuid) to service_role;
revoke execute on function public.record_manual_sale(jsonb, text, text, jsonb, int, uuid, int, timestamptz, text, uuid, text) from public, anon, authenticated;
grant  execute on function public.record_manual_sale(jsonb, text, text, jsonb, int, uuid, int, timestamptz, text, uuid, text) to service_role;
grant  execute on function public.normalize_ng_phone(text) to anon, authenticated, service_role;
