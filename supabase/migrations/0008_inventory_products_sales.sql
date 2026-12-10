-- 0008 — Inventory, product admin and manual sales (architecture by Claude; UI built by Codex).
-- All money in kobo. All stock changes go through adjust_stock() (ledger + balance).

-- ---------------------------------------------------------------------------
-- Products / variants
-- ---------------------------------------------------------------------------
alter table public.product_variants
  add column cost_kobo int check (cost_kobo is null or cost_kobo >= 0);   -- unit cost, for profit; null = not set

alter table public.products
  add column new_until timestamptz;   -- "NEW" badge + homepage banner while new_until > now()

-- ---------------------------------------------------------------------------
-- Inventory movement reasons
-- ---------------------------------------------------------------------------
alter table public.inventory_movements drop constraint inventory_movements_reason_check;
alter table public.inventory_movements add constraint inventory_movements_reason_check check (reason in (
  'initial', 'restock', 'sale', 'adjustment', 'return', 'cancellation',
  'damaged', 'lost', 'expired', 'stock_count'
));

/**
 * record_stock_movement — the ONLY entry point admins use to change stock by hand.
 *   restock | return            → p_quantity > 0 is ADDED
 *   damaged | lost | expired    → p_quantity > 0 is REMOVED
 *   stock_count                 → p_quantity >= 0 is the NEW TOTAL counted on the shelf
 * Locks the variant row so concurrent sales/adjustments can't race. Returns the new stock.
 */
create or replace function public.record_stock_movement(
  p_variant_id uuid,
  p_reason     text,
  p_quantity   int,
  p_note       text,
  p_actor      uuid
) returns int
language plpgsql security definer set search_path = public as $$
declare
  current_stock int;
  delta int;
begin
  select stock into current_stock from public.product_variants where id = p_variant_id for update;
  if not found then
    raise exception 'VARIANT_NOT_FOUND';
  end if;

  if p_reason in ('restock', 'return') then
    if p_quantity is null or p_quantity <= 0 then raise exception 'QUANTITY_MUST_BE_POSITIVE'; end if;
    delta := p_quantity;
  elsif p_reason in ('damaged', 'lost', 'expired') then
    if p_quantity is null or p_quantity <= 0 then raise exception 'QUANTITY_MUST_BE_POSITIVE'; end if;
    if p_quantity > current_stock then
      raise exception 'INSUFFICIENT_STOCK: only % in stock', current_stock;
    end if;
    delta := -p_quantity;
  elsif p_reason = 'stock_count' then
    if p_quantity is null or p_quantity < 0 then raise exception 'COUNT_MUST_BE_ZERO_OR_MORE'; end if;
    delta := p_quantity - current_stock;
    if delta = 0 then
      return current_stock;          -- count matches; nothing to record
    end if;
  else
    raise exception 'INVALID_REASON';
  end if;

  if p_reason in ('damaged', 'lost', 'expired', 'stock_count') and coalesce(trim(p_note), '') = '' then
    raise exception 'NOTE_REQUIRED';    -- removals and corrections must say why
  end if;

  return public.adjust_stock(p_variant_id, delta, p_reason, nullif(trim(p_note), ''), null, p_actor);
end $$;

-- ---------------------------------------------------------------------------
-- Manual sales: orders without an online customer/address
-- ---------------------------------------------------------------------------
alter table public.orders
  alter column customer_id        drop not null,
  alter column email              drop not null,
  alter column phone              drop not null,
  alter column last_name          drop not null,
  alter column state              drop not null,
  alter column city               drop not null,
  alter column address            drop not null;

-- Website orders must still carry full contact + address.
alter table public.orders add constraint orders_online_contact_required check (
  source = 'manual' or (
    customer_id is not null and email is not null and phone is not null and last_name is not null
    and state is not null and city is not null and address is not null
  )
);

/**
 * record_manual_sale — record a sale made outside the website (walk-in, WhatsApp, phone).
 * Atomic: validates, locks variants, refuses to oversell, snapshots names/prices,
 * creates order + items + payment row, deducts stock, writes an audit event.
 * The money is treated as RECEIVED (payment_status = 'successful', paid_at = p_sold_at).
 *
 * p_items: [{"variant_id": uuid, "quantity": int, "unit_price_kobo": int|null}]
 *          unit_price_kobo null → current catalogue price. (Callers must only allow
 *          overrides for roles with products.edit — enforced in the server layer.)
 * p_customer: {"first_name","last_name","phone","email","address","city","state"} — all optional.
 * p_fulfilment: 'collected' → status 'delivered';  'to_deliver' → status 'paid' (then normal flow).
 *
 * Errors are raised with a stable CODE prefix the server maps to friendly messages:
 *   EMPTY_SALE, TOO_MANY_LINES, DUPLICATE_ITEM, BAD_QUANTITY, BAD_PRICE, VARIANT_NOT_FOUND,
 *   INSUFFICIENT_STOCK: <name>: only N left, BAD_PAYMENT_METHOD, BAD_FULFILMENT,
 *   SOLD_AT_IN_FUTURE, BAD_DISCOUNT, BAD_DELIVERY_FEE
 */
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
  c_first     text := coalesce(nullif(trim(cust->>'first_name'), ''), 'Walk-in');
  c_last      text := nullif(trim(cust->>'last_name'), '');
  c_phone     text := nullif(trim(cust->>'phone'), '');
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

  -- ---- customer (only when we have enough to make a real record) ---------
  if c_email is not null and c_phone is not null then
    insert into public.customers (email, first_name, last_name, phone)
    values (c_email, c_first, coalesce(c_last, ''), c_phone)
    on conflict (email) do update set phone = excluded.phone
    returning id into customer;
  end if;

  -- ---- order + items + payment -------------------------------------------
  insert into public.orders (
    customer_id, email, first_name, last_name, phone, state, city, address,
    delivery_zone_id, delivery_zone_name,
    subtotal_kobo, delivery_fee_kobo, discount_kobo, total_kobo,
    payment_status, status, paid_at, stock_committed,
    source, payment_method, recorded_by, admin_note
  ) values (
    customer, c_email, c_first, c_last, c_phone,
    nullif(trim(cust->>'state'), ''), nullif(trim(cust->>'city'), ''), nullif(trim(cust->>'address'), ''),
    p_delivery_zone_id, zone_name,
    subtotal, coalesce(p_delivery_fee_kobo, 0), coalesce(p_discount_kobo, 0), total,
    'successful', case when p_fulfilment = 'collected' then 'delivered' else 'paid' end, sold_at, true,
    'manual', p_payment_method, p_actor, nullif(trim(p_note), '')
  )
  returning id, orders.order_number into o_id, o_number;

  -- Unguessable reference so the existing /api/receipt/<reference> link works for manual sales too.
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

  insert into public.order_events (order_id, kind, to_value, note, actor, actor_email)
  values (o_id, 'created', 'manual_sale', 'Manual sale recorded (' || p_payment_method || ')', p_actor, p_actor_email);

  return query select o_id, o_number, ref;
end $$;

-- ---------------------------------------------------------------------------
-- Permissions: server (secret key) only
-- ---------------------------------------------------------------------------
revoke execute on function public.record_stock_movement(uuid, text, int, text, uuid) from public, anon, authenticated;
revoke execute on function public.record_manual_sale(jsonb, text, text, jsonb, int, uuid, int, timestamptz, text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_stock_movement(uuid, text, int, text, uuid) to service_role;
grant execute on function public.record_manual_sale(jsonb, text, text, jsonb, int, uuid, int, timestamptz, text, uuid, text) to service_role;
