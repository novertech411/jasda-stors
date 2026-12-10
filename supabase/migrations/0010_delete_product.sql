-- 0010: safe product delete.
-- Deletes a product only if it has never been sold or had stock changed by hand
-- (only 'initial' movements). Locks the product and its variants FOR UPDATE, which
-- blocks concurrent sales (FK inserts into order_items take KEY SHARE on the variant)
-- and stock changes (adjust_stock locks the variant) until we commit.
-- Returns the storage paths of the product's images so the server can delete the files.

create or replace function public.delete_product(p_product_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  paths text[];
begin
  perform 1 from public.products where id = p_product_id for update;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;

  perform 1 from public.product_variants where product_id = p_product_id order by id for update;

  if exists (
    select 1 from public.order_items oi
      join public.product_variants v on v.id = oi.variant_id
     where v.product_id = p_product_id
  ) or exists (
    select 1 from public.inventory_movements m
      join public.product_variants v on v.id = m.variant_id
     where v.product_id = p_product_id and m.reason <> 'initial'
  ) then
    raise exception 'HAS_HISTORY';
  end if;

  select coalesce(array_agg(storage_path), '{}') into paths
    from public.product_images where product_id = p_product_id;

  delete from public.products where id = p_product_id;  -- cascades variants, images, movements
  return paths;
end $$;

revoke all on function public.delete_product(uuid) from public, anon, authenticated;
grant execute on function public.delete_product(uuid) to service_role;
