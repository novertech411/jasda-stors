-- 0009 — Cost prices are private. The public (anon) and logged-in (authenticated) API roles
-- may read every product_variants column EXCEPT cost_kobo. The server (service_role) reads all.
-- If you add a public column to product_variants later, add it to this grant list too.
revoke select on public.product_variants from anon, authenticated;
grant select (
  id, product_id, sku, name, size_ml, price_kobo, compare_at_kobo, stock,
  low_stock_threshold, is_active, sort_order, created_at, updated_at
) on public.product_variants to anon, authenticated;
