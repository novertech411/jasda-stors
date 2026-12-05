-- ONE-TIME SETUP: paste this whole file into Supabase > SQL Editor > New query > Run.
-- Generated from supabase/migrations/0001 + 0002. Safe to run once.

begin;
create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now());
alter table public._migrations enable row level security;

-- ===== 0001_catalogue.sql =====
-- 0001 — Catalogue, inventory and admin roles
-- Money is stored as integer kobo (₦1 = 100 kobo).

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Admin roles
-- ---------------------------------------------------------------------------
create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'staff' check (role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now()
);

-- SECURITY DEFINER so RLS policies can call it without recursing into admin_users' own RLS.
create or replace function public.is_admin(min_role text default 'staff')
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admin_users a
    where a.user_id = auth.uid()
      and case min_role
            when 'owner' then a.role = 'owner'
            when 'admin' then a.role in ('owner', 'admin')
            else true
          end
  );
$$;

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------
create table public.product_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  description text,
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.products (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name              text not null,
  short_description text,
  description       text,
  category_id       uuid references public.product_categories (id) on delete set null,
  status            text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  is_featured       boolean not null default false,
  is_best_seller    boolean not null default false,
  sort_order        int not null default 0,
  seo_title         text,
  seo_description   text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index products_status_idx   on public.products (status);
create index products_category_idx on public.products (category_id);

create table public.product_variants (
  id                  uuid primary key default gen_random_uuid(),
  product_id          uuid not null references public.products (id) on delete cascade,
  sku                 text not null unique,
  name                text not null,                       -- e.g. "30ml"
  size_ml             int check (size_ml > 0),
  price_kobo          int not null check (price_kobo > 0),
  compare_at_kobo     int check (compare_at_kobo is null or compare_at_kobo > price_kobo),
  stock               int not null default 0 check (stock >= 0),   -- hard floor: no overselling
  low_stock_threshold int not null default 10 check (low_stock_threshold >= 0),
  is_active           boolean not null default true,
  sort_order          int not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index product_variants_product_idx on public.product_variants (product_id);

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  variant_id   uuid references public.product_variants (id) on delete set null,
  storage_path text not null,           -- path inside the "product-images" bucket
  alt          text not null default '',
  sort_order   int not null default 0,
  created_at   timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

-- ---------------------------------------------------------------------------
-- Inventory ledger. product_variants.stock is the running balance;
-- every change goes through adjust_stock() so the ledger and balance never drift.
-- ---------------------------------------------------------------------------
create table public.inventory_movements (
  id         uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  delta      int  not null check (delta <> 0),
  reason     text not null check (reason in ('initial', 'restock', 'sale', 'adjustment', 'return', 'cancellation')),
  order_id   uuid,                      -- FK added when orders table exists
  note       text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index inventory_movements_variant_idx on public.inventory_movements (variant_id, created_at desc);

create or replace function public.adjust_stock(
  p_variant_id uuid,
  p_delta      int,
  p_reason     text,
  p_note       text default null,
  p_order_id   uuid default null,
  p_actor      uuid default null
) returns int
language plpgsql security definer set search_path = public as $$
declare
  new_stock int;
begin
  update public.product_variants
     set stock = stock + p_delta
   where id = p_variant_id
  returning stock into new_stock;            -- CHECK (stock >= 0) aborts if this would oversell

  if not found then
    raise exception 'variant % not found', p_variant_id;
  end if;

  insert into public.inventory_movements (variant_id, delta, reason, note, order_id, created_by)
  values (p_variant_id, p_delta, p_reason, p_note, p_order_id, p_actor);

  return new_stock;
end $$;
-- Only the server (secret key) may call this.
revoke execute on function public.adjust_stock from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger product_categories_updated_at before update on public.product_categories
  for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger product_variants_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Public (publishable key): read active catalogue only.
-- Admins (logged in, in admin_users): read everything.
-- All writes go through the server with the secret key, which bypasses RLS.
-- ---------------------------------------------------------------------------
alter table public.admin_users         enable row level security;
alter table public.product_categories  enable row level security;
alter table public.products            enable row level security;
alter table public.product_variants    enable row level security;
alter table public.product_images      enable row level security;
alter table public.inventory_movements enable row level security;

create policy "admins read admin_users" on public.admin_users
  for select to authenticated using (public.is_admin());

create policy "public read categories" on public.product_categories
  for select to anon, authenticated using (true);

create policy "public read active products" on public.products
  for select to anon, authenticated using (status = 'active' or public.is_admin());

create policy "public read active variants" on public.product_variants
  for select to anon, authenticated using (
    (is_active and exists (select 1 from public.products p where p.id = product_id and p.status = 'active'))
    or public.is_admin()
  );

create policy "public read images of active products" on public.product_images
  for select to anon, authenticated using (
    exists (select 1 from public.products p where p.id = product_id and p.status = 'active')
    or public.is_admin()
  );

create policy "admins read inventory" on public.inventory_movements
  for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage bucket for product images (public read; uploads via server only)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880,
        array['image/webp', 'image/jpeg', 'image/png', 'image/avif'])
on conflict (id) do nothing;
insert into public._migrations (name) values ('0001_catalogue.sql');

-- ===== 0002_seed_jasda_catalogue.sql =====
-- 0002 — Seed the real JASDA catalogue: one product, three sizes, 100 in stock each.
-- Prices in kobo: 30ml ₦2,500 · 100ml ₦6,450 · 500ml ₦28,500.
-- Image files are uploaded separately by scripts/upload-product-images.mjs.

insert into public.product_categories (slug, name, description, sort_order)
values ('coconut-oil', 'Coconut Oil', 'Pure virgin cold-pressed coconut oil.', 0)
on conflict (slug) do nothing;

insert into public.products
  (slug, name, short_description, description, category_id, status, is_featured, is_best_seller, sort_order,
   seo_title, seo_description)
select
  'pure-virgin-coconut-oil',
  'Pure Virgin Coconut Oil',
  'Cold-pressed, unrefined Nigerian coconut oil for skin, hair and everyday wellness.',
  E'Small-batch, unrefined Nigerian coconut oil — extracted without heat or chemicals.\n\n'
  'Use it as a daily moisturiser for skin, a sealing oil for hair and scalp, or in your kitchen.',
  c.id, 'active', true, true, 0,
  'Pure Virgin Coconut Oil — JASDA Stores',
  'Cold-pressed, unrefined Nigerian coconut oil in 30ml, 100ml and 500ml sizes.'
from public.product_categories c
where c.slug = 'coconut-oil'
on conflict (slug) do nothing;

insert into public.product_variants (product_id, sku, name, size_ml, price_kobo, stock, sort_order)
select p.id, v.sku, v.name, v.size_ml, v.price_kobo, 0, v.sort_order
from public.products p
cross join (values
  ('JASDA-PVCO-30',  '30ml',   30,  250000, 0),
  ('JASDA-PVCO-100', '100ml', 100,  645000, 1),
  ('JASDA-PVCO-500', '500ml', 500, 2850000, 2)
) as v (sku, name, size_ml, price_kobo, sort_order)
where p.slug = 'pure-virgin-coconut-oil'
on conflict (sku) do nothing;

-- Opening stock goes through the ledger so the history starts correctly.
select public.adjust_stock(v.id, 100, 'initial', 'Opening stock')
from public.product_variants v
where v.sku in ('JASDA-PVCO-30', 'JASDA-PVCO-100', 'JASDA-PVCO-500')
  and not exists (
    select 1 from public.inventory_movements m where m.variant_id = v.id and m.reason = 'initial'
  );

-- Images: a product-level hero plus one per size.
insert into public.product_images (product_id, variant_id, storage_path, alt, sort_order)
select p.id, v.id, i.path, i.alt, i.sort_order
from public.products p
cross join (values
  (null,             'pure-virgin-coconut-oil/hero.webp',    'JASDA Pure Virgin Coconut Oil bottle with fresh coconuts', 0),
  ('JASDA-PVCO-500', 'pure-virgin-coconut-oil/500ml.webp',   'JASDA Pure Virgin Coconut Oil — 500ml bottle', 1),
  ('JASDA-PVCO-100', 'pure-virgin-coconut-oil/100ml.webp',   'JASDA Pure Virgin Coconut Oil — 100ml tube', 2),
  ('JASDA-PVCO-30',  'pure-virgin-coconut-oil/30ml.webp',    'JASDA Pure Virgin Coconut Oil — 30ml nozzle bottle', 3)
) as i (sku, path, alt, sort_order)
left join public.product_variants v on v.sku = i.sku
where p.slug = 'pure-virgin-coconut-oil'
  and not exists (select 1 from public.product_images x where x.storage_path = i.path);
insert into public._migrations (name) values ('0002_seed_jasda_catalogue.sql');

commit;
