-- 0012: quick sales link (secret link + PIN) and "pick an existing customer" in sales.
--
--   * sales_links: a long secret token (stored as sha256) + a 6-digit PIN (bcrypt).
--     Owner creates/disables/changes PIN from the admin. 5 wrong PINs -> locked 15 min.
--   * sales_link_sessions: after a correct PIN the phone gets a 12-hour session token
--     (stored as sha256). Disabling a link or changing its PIN ends all its sessions.
--   * record_link_sale(): records a sale for a valid session. Always list price, no
--     discount, sold "now", delivery fee taken from the zone. Marks orders.sales_link_id.
--   * search_customers_for_link(): max 5 matches, phone masked.
--   * record_manual_sale(): p_customer may now carry "customer_id" (picked from search);
--     the stored email/phone/name fill any blank fields.
-- All functions: service_role only. Tables: no access for anon/authenticated (hashes).

create table public.sales_links (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(trim(name)) between 1 and 60),
  token_hash      text not null unique,
  pin_hash        text not null,
  is_active       boolean not null default true,
  failed_attempts int not null default 0,
  locked_until    timestamptz,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  last_used_at    timestamptz,
  revoked_at      timestamptz
);

create table public.sales_link_sessions (
  id         uuid primary key default gen_random_uuid(),
  link_id    uuid not null references public.sales_links (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sales_link_sessions_link_idx on public.sales_link_sessions (link_id);

alter table public.sales_links enable row level security;
alter table public.sales_link_sessions enable row level security;
revoke all on public.sales_links, public.sales_link_sessions from public, anon, authenticated;
grant all on public.sales_links, public.sales_link_sessions to service_role;

alter table public.orders add column sales_link_id uuid references public.sales_links (id) on delete set null;

create or replace function public._sha256_hex(p text)
returns text language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(p, 'sha256'), 'hex')
$$;

-- ---------------------------------------------------------------------------
-- owner actions
-- ---------------------------------------------------------------------------
create or replace function public.create_sales_link(p_name text, p_pin text, p_actor uuid)
returns table (link_id uuid, token text)
language plpgsql security definer set search_path = public, extensions as $$
declare
  t  text := encode(extensions.gen_random_bytes(24), 'hex');
  id uuid;
begin
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then raise exception 'PIN_MUST_BE_6_DIGITS'; end if;
  insert into public.sales_links (name, token_hash, pin_hash, created_by)
  values (trim(p_name), public._sha256_hex(t), extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), p_actor)
  returning sales_links.id into id;
  return query select id, t;
end $$;

create or replace function public.set_sales_link_pin(p_link_id uuid, p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then raise exception 'PIN_MUST_BE_6_DIGITS'; end if;
  update public.sales_links
     set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 10)),
         failed_attempts = 0, locked_until = null
   where id = p_link_id;
  if not found then raise exception 'LINK_NOT_FOUND'; end if;
  delete from public.sales_link_sessions where link_id = p_link_id;
end $$;

create or replace function public.set_sales_link_active(p_link_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.sales_links
     set is_active = p_active,
         revoked_at = case when p_active then null else now() end,
         failed_attempts = 0, locked_until = null
   where id = p_link_id;
  if not found then raise exception 'LINK_NOT_FOUND'; end if;
  if not p_active then delete from public.sales_link_sessions where link_id = p_link_id; end if;
end $$;

-- ---------------------------------------------------------------------------
-- link user: open a session with token + PIN.
-- Returns a status instead of raising, so the failed-attempt counter is saved.
--   status: ok | invalid (unknown/disabled link) | bad_pin | locked
-- ---------------------------------------------------------------------------
create or replace function public.open_sales_session(p_token text, p_pin text)
returns table (status text, session_token text, link_name text, until timestamptz)
language plpgsql security definer set search_path = public, extensions as $$
declare
  l record;
  s text;
begin
  select * into l from public.sales_links
   where token_hash = public._sha256_hex(coalesce(p_token, '')) for update;
  if not found or not l.is_active then
    return query select 'invalid'::text, null::text, null::text, null::timestamptz; return;
  end if;
  if l.locked_until is not null and l.locked_until > now() then
    return query select 'locked'::text, null::text, l.name, l.locked_until; return;
  end if;

  if p_pin is null or extensions.crypt(p_pin, l.pin_hash) <> l.pin_hash then
    if l.failed_attempts + 1 >= 5 then
      update public.sales_links set failed_attempts = 0, locked_until = now() + interval '15 minutes' where id = l.id;
      return query select 'locked'::text, null::text, l.name, now() + interval '15 minutes'; return;
    end if;
    update public.sales_links set failed_attempts = failed_attempts + 1 where id = l.id;
    return query select 'bad_pin'::text, null::text, l.name, null::timestamptz; return;
  end if;

  s := encode(extensions.gen_random_bytes(32), 'hex');
  delete from public.sales_link_sessions where link_id = l.id and expires_at < now();
  insert into public.sales_link_sessions (link_id, token_hash, expires_at)
  values (l.id, public._sha256_hex(s), now() + interval '12 hours');
  update public.sales_links set failed_attempts = 0, locked_until = null, last_used_at = now() where id = l.id;
  return query select 'ok'::text, s, l.name, now() + interval '12 hours';
end $$;

-- Validate a session; raises SESSION_INVALID. Returns the link.
create or replace function public.sales_session_link(p_session text)
returns table (link_id uuid, link_name text)
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select l.id, l.name into r
    from public.sales_link_sessions s
    join public.sales_links l on l.id = s.link_id
   where s.token_hash = public._sha256_hex(coalesce(p_session, ''))
     and s.expires_at > now() and l.is_active;
  if not found then raise exception 'SESSION_INVALID'; end if;
  update public.sales_links set last_used_at = now() where id = r.id;
  return query select r.id, r.name;
end $$;

create or replace function public.close_sales_session(p_session text)
returns void language sql security definer set search_path = public as $$
  delete from public.sales_link_sessions where token_hash = public._sha256_hex(coalesce(p_session, ''));
$$;

-- ---------------------------------------------------------------------------
-- link user: customer search (min 3 chars, max 5 results, masked phone)
-- ---------------------------------------------------------------------------
create or replace function public.search_customers_for_link(p_session text, p_q text)
returns table (customer_id uuid, name text, phone_masked text, paid_orders int, last_order_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  q  text := trim(coalesce(p_q, ''));
  pk text := public.normalize_ng_phone(q);
begin
  perform public.sales_session_link(p_session);
  if length(q) < 3 then return; end if;
  return query
    select c.id,
           trim(c.first_name || ' ' || coalesce(c.last_name, '')),
           case when c.phone_key is null then null
                else '0' || substr(c.phone_key, 4, 3) || ' *** ' || right(c.phone_key, 4) end,
           c.paid_orders, c.last_order_at
      from public.customer_summary c
     where (c.first_name || ' ' || coalesce(c.last_name, '')) ilike '%' || replace(replace(q, '%', ''), '_', '') || '%'
        or (length(regexp_replace(q, '\D', '', 'g')) >= 7 and c.phone_key like '%' || right(pk, 10) || '%')
     order by c.last_order_at desc nulls last
     limit 5;
end $$;

-- ---------------------------------------------------------------------------
-- link user: record a sale
-- ---------------------------------------------------------------------------
create or replace function public.record_link_sale(
  p_session          text,
  p_items            jsonb,
  p_payment_method   text,
  p_fulfilment       text,
  p_customer         jsonb,
  p_delivery_zone_id uuid,
  p_note             text
) returns table (order_id uuid, order_number text, payment_reference text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  lk  record;
  fee int := 0;
  r   record;
begin
  select * into lk from public.sales_session_link(p_session);
  if p_items is not null and jsonb_typeof(p_items) = 'array' and exists (
    select 1 from jsonb_array_elements(p_items) x where x ? 'unit_price_kobo'
  ) then
    raise exception 'PRICE_OVERRIDE_NOT_ALLOWED';
  end if;
  if p_fulfilment = 'to_deliver' and p_delivery_zone_id is not null then
    select fee_kobo into fee from public.delivery_zones where id = p_delivery_zone_id and is_active;
    if not found then raise exception 'BAD_DELIVERY_ZONE'; end if;
  end if;

  select * into r from public.record_manual_sale(
    p_items, p_payment_method, p_fulfilment, p_customer,
    fee, case when p_fulfilment = 'to_deliver' then p_delivery_zone_id end,
    0, null, p_note, null, 'Sales link: ' || lk.link_name
  );
  update public.orders set sales_link_id = lk.link_id where id = r.order_id;
  return query select r.order_id, r.order_number, r.payment_reference;
end $$;

-- record_manual_sale: same as 0011 + customer_id support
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
  c_id        uuid := nullif(trim(cust->>'customer_id'), '')::uuid;
  known       record;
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

  -- ---- customer: picked from search (customer_id) and/or matched by email or phone
  if c_id is not null then
    select email, phone, first_name, last_name into known from public.customers where id = c_id;
    if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
    c_email := coalesce(c_email, known.email);
    c_phone := coalesce(c_phone, known.phone);
    c_first := coalesce(c_first, nullif(known.first_name, 'Walk-in'));
    c_last  := coalesce(c_last, known.last_name);
  end if;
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

revoke execute on function public._sha256_hex(text) from public, anon, authenticated;
grant  execute on function public._sha256_hex(text) to service_role;
revoke execute on function public.create_sales_link(text, text, uuid) from public, anon, authenticated;
grant  execute on function public.create_sales_link(text, text, uuid) to service_role;
revoke execute on function public.set_sales_link_pin(uuid, text) from public, anon, authenticated;
grant  execute on function public.set_sales_link_pin(uuid, text) to service_role;
revoke execute on function public.set_sales_link_active(uuid, boolean) from public, anon, authenticated;
grant  execute on function public.set_sales_link_active(uuid, boolean) to service_role;
revoke execute on function public.open_sales_session(text, text) from public, anon, authenticated;
grant  execute on function public.open_sales_session(text, text) to service_role;
revoke execute on function public.sales_session_link(text) from public, anon, authenticated;
grant  execute on function public.sales_session_link(text) to service_role;
revoke execute on function public.close_sales_session(text) from public, anon, authenticated;
grant  execute on function public.close_sales_session(text) to service_role;
revoke execute on function public.search_customers_for_link(text, text) from public, anon, authenticated;
grant  execute on function public.search_customers_for_link(text, text) to service_role;
revoke execute on function public.record_link_sale(text, jsonb, text, text, jsonb, uuid, text) from public, anon, authenticated;
grant  execute on function public.record_link_sale(text, jsonb, text, text, jsonb, uuid, text) to service_role;
revoke execute on function public.record_manual_sale(jsonb, text, text, jsonb, int, uuid, int, timestamptz, text, uuid, text) from public, anon, authenticated;
grant  execute on function public.record_manual_sale(jsonb, text, text, jsonb, int, uuid, int, timestamptz, text, uuid, text) to service_role;
