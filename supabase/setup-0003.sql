-- Paste into Supabase > SQL Editor > New query > Run.
begin;
-- 0003 — Table privileges for the Data API roles.
-- This project does not auto-grant new tables to API roles, so grant explicitly.
-- Grants say WHICH tables a role may touch; RLS policies (0001) still decide WHICH ROWS.

grant usage on schema public to anon, authenticated, service_role;

-- Public storefront: read-only catalogue (RLS limits to active products).
grant select on public.product_categories, public.products, public.product_variants, public.product_images
  to anon, authenticated;

-- Logged-in admins read these (RLS: is_admin()).
grant select on public.admin_users, public.inventory_movements to authenticated;

-- Server (secret key) does all writes.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on function public.adjust_stock(uuid, int, text, text, uuid, uuid) to service_role;
grant execute on function public.is_admin(text) to anon, authenticated, service_role;

-- Future tables created by migrations: server gets full access by default;
-- public access is always granted explicitly per table.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
insert into public._migrations (name) values ('0003_grants.sql');
commit;
