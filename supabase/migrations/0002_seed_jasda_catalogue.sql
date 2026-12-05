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
