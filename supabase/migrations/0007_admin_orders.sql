-- 0007 — Admin: order source/payment method, audit trail of status changes.
-- Every sale is an order: online (website, Paystack) or manual (recorded in admin).

alter table public.orders
  add column source         text not null default 'online' check (source in ('online', 'manual')),
  add column payment_method text not null default 'paystack'
             check (payment_method in ('paystack', 'cash', 'bank_transfer', 'pos', 'other')),
  add column recorded_by    uuid references auth.users (id) on delete set null,
  add column admin_note     text;

create index orders_source_idx on public.orders (source);

-- Who changed what, when. Written by the server on every status/payment change made in admin.
create table public.order_events (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  kind       text not null check (kind in ('status', 'payment', 'note', 'created')),
  from_value text,
  to_value   text,
  note       text,
  actor      uuid references auth.users (id) on delete set null,
  actor_email text,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

alter table public.order_events enable row level security;
create policy "admins read order events" on public.order_events
  for select to authenticated using (public.is_admin());
grant select on public.order_events to authenticated;
grant all on public.order_events to service_role;
