-- 0013: accounting foundations.
--   * order_items.unit_cost_kobo: cost price snapshotted when the line is created (trigger),
--     so profit stays correct when cost prices change later. Hidden from API roles.
--   * sales_ledger view: one row per product line of every PAID order (online + manual).
--   * paid_orders view: one row per PAID order (for delivery/discount/total figures).
--   Both views: service_role only (the server enforces accounting.view).
--   * Hardening: drop leftover TRUNCATE/TRIGGER/REFERENCES grants from anon/authenticated.

-- ---------------------------------------------------------------------------
-- cost snapshot
-- ---------------------------------------------------------------------------
alter table public.order_items
  add column unit_cost_kobo int check (unit_cost_kobo is null or unit_cost_kobo >= 0);

comment on column public.order_items.unit_cost_kobo is
  'Cost price per unit at the time of sale (copied from product_variants.cost_kobo). Null = cost was not set.';

create or replace function public.order_items_snapshot_cost()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.unit_cost_kobo is null and new.variant_id is not null then
    select cost_kobo into new.unit_cost_kobo from public.product_variants where id = new.variant_id;
  end if;
  return new;
end $$;

create trigger order_items_snapshot_cost
  before insert on public.order_items
  for each row execute function public.order_items_snapshot_cost();

-- Existing lines: best available value is today's cost.
update public.order_items oi
   set unit_cost_kobo = v.cost_kobo
  from public.product_variants v
 where v.id = oi.variant_id and oi.unit_cost_kobo is null and v.cost_kobo is not null;

-- Hide the cost column from API roles (staff are "authenticated" too).
revoke select on public.order_items from anon, authenticated;
grant select (id, order_id, variant_id, product_name, variant_name, sku,
              unit_price_kobo, quantity, line_total_kobo)
  on public.order_items to authenticated;

revoke execute on function public.order_items_snapshot_cost() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- paid_orders: one row per paid order
-- ---------------------------------------------------------------------------
create or replace view public.paid_orders as
select
  o.id                                          as order_id,
  o.order_number,
  o.paid_at                                     as sold_at,
  (o.paid_at at time zone 'Africa/Lagos')::date as sold_on,
  o.source,                                     -- online | manual
  case when o.source = 'online' then 'website'
       when o.sales_link_id is not null then 'sales_link'
       else 'admin' end                         as recorded_via,
  o.payment_method,                             -- paystack | cash | bank_transfer | pos | other
  p.channel                                     as payment_channel,  -- paystack: card, bank, ussd, …
  o.customer_id,
  nullif(trim(concat_ws(' ', o.first_name, o.last_name)), '') as customer_name,
  o.phone                                       as customer_phone,
  o.email                                       as customer_email,
  o.delivery_zone_name,
  o.city,
  o.state,
  o.subtotal_kobo,
  o.delivery_fee_kobo,
  o.discount_kobo,
  o.total_kobo,
  o.status                                      as fulfilment_status,
  o.sales_link_id,
  sl.name                                       as sales_link_name,
  o.recorded_by,
  o.heard_about,
  o.intended_use
from public.orders o
left join public.sales_links sl on sl.id = o.sales_link_id
left join lateral (
  select channel from public.payments
   where order_id = o.id and status = 'successful'
   order by paid_at desc nulls last limit 1
) p on true
where o.payment_status = 'successful';

-- ---------------------------------------------------------------------------
-- sales_ledger: one row per product line of a paid order
-- ---------------------------------------------------------------------------
create or replace view public.sales_ledger as
select
  oi.id                     as line_id,
  po.order_id, po.order_number, po.sold_at, po.sold_on,
  po.source, po.recorded_via, po.payment_method, po.payment_channel,
  po.customer_id, po.customer_name, po.customer_phone, po.customer_email,
  po.delivery_zone_name, po.city, po.state, po.fulfilment_status,
  po.sales_link_id, po.sales_link_name, po.recorded_by,
  oi.variant_id,
  pv.product_id,            -- null if the variant was deleted; use product_name for grouping
  oi.product_name,
  oi.variant_name,
  oi.sku,
  oi.quantity,
  oi.unit_price_kobo,
  oi.line_total_kobo,
  oi.unit_cost_kobo,
  oi.unit_cost_kobo * oi.quantity as line_cost_kobo   -- null when cost unknown
from public.order_items oi
join public.paid_orders po on po.order_id = oi.order_id
left join public.product_variants pv on pv.id = oi.variant_id;

revoke all on public.paid_orders, public.sales_ledger from public, anon, authenticated;
grant select on public.paid_orders, public.sales_ledger to service_role;

-- ---------------------------------------------------------------------------
-- hardening: API roles never need these on any table
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select quote_ident(tablename) from pg_tables where schemaname = 'public' loop
    execute format('revoke truncate, trigger, references on public.%s from anon, authenticated', t);
  end loop;
end $$;
