-- Put the card sizes and SheaCoco before the regular coconut oil range.
update public.products
set sort_order = 3
where slug = 'pure-virgin-coconut-oil';

insert into public.products
  (slug, name, short_description, description, category_id, status, is_featured, is_best_seller, sort_order)
values
  ('cold-pressed-coconut-oil-card', 'Cold-pressed Coconut Oil Card',
   'Cold-pressed coconut oil for daily skin and hair care, available in 30ml and 100ml.',
   'Use it as a daily moisturiser or to seal in moisture on your hair and scalp. Choose the 30ml tub or the 100ml Coconut Oil Card.',
   (select id from public.product_categories where slug = 'coconut-oil'), 'active', true, true, 0),
  ('jasda-sheacoco', 'Jasda SheaCoco (Harmattan Remedy)',
   'Jasda SheaCoco for your Harmattan skincare routine.',
   'Work Jasda SheaCoco into your daily moisturising routine during the dry Harmattan season.',
   null, 'active', true, true, 1)
on conflict (slug) do nothing;

-- Retain the existing 30ml variant ID and its inventory history.
update public.product_variants
set product_id = (select id from public.products where slug = 'cold-pressed-coconut-oil-card'),
    price_kobo = 350000,
    sort_order = 0
where sku = 'JASDA-PVCO-30';

insert into public.product_variants (product_id, sku, name, size_ml, price_kobo, sort_order)
select p.id, v.sku, v.name, v.size_ml, v.price_kobo, v.sort_order
from (values
  ('cold-pressed-coconut-oil-card', 'JASDA-CARD-100', '100ml', 100, 725000, 1),
  ('jasda-sheacoco', 'JASDA-SHEACOCO', 'SheaCoco', null, 700000, 0),
  ('pure-virgin-coconut-oil', 'JASDA-PVCO-5000', '5 Litre', 5000, 18500000, 3)
) as v (slug, sku, name, size_ml, price_kobo, sort_order)
join public.products p on p.slug = v.slug
on conflict (sku) do nothing;

select public.adjust_stock(v.id, 30, 'initial', 'Opening stock')
from public.product_variants v
where v.sku in ('JASDA-CARD-100', 'JASDA-SHEACOCO')
  and not exists (
    select 1 from public.inventory_movements m where m.variant_id = v.id and m.reason = 'initial'
  );

update public.product_images
set product_id = v.product_id,
    storage_path = 'cold-pressed-coconut-oil-card/30ml.webp',
    alt = '30ml Cold-pressed Coconut Oil Card',
    sort_order = 0
from public.product_variants v
where v.sku = 'JASDA-PVCO-30'
  and product_images.variant_id = v.id
  and product_images.storage_path = 'pure-virgin-coconut-oil/30ml.webp';

insert into public.product_images (product_id, variant_id, storage_path, alt, sort_order)
select v.product_id, v.id, i.path, i.alt, i.sort_order
from (values
  ('JASDA-PVCO-30', 'cold-pressed-coconut-oil-card/30ml.webp', '30ml Cold-pressed Coconut Oil Card', 0),
  ('JASDA-CARD-100', 'cold-pressed-coconut-oil-card/100ml.webp', '100ml Cold-pressed Coconut Oil Card', 1),
  ('JASDA-SHEACOCO', 'jasda-sheacoco/sheacoco.webp', 'Jasda SheaCoco (Harmattan Remedy)', 0)
) as i (sku, path, alt, sort_order)
join public.product_variants v on v.sku = i.sku
where not exists (select 1 from public.product_images x where x.storage_path = i.path);
