import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { productImageUrl, supabase } from "./supabase";

import { bundledImages } from "./catalogue-images";

export const bundledImageSlugs = [
  ...new Set(Object.keys(bundledImages).map((path) => path.split("/")[0])),
];

export interface CatalogueImage {
  url: string;
  alt: string;
  variantId: string | null;
}

export interface CatalogueVariant {
  id: string;
  sku: string;
  name: string;
  sizeMl: number | null;
  priceKobo: number;
  compareAtKobo: number | null;
  stock: number;
  lowStockThreshold: number;
}

export interface CatalogueProduct {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  isNew: boolean;
  newUntil: string | null;
  isFeatured: boolean;
  isBestSeller: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  category: { slug: string; name: string } | null;
  images: CatalogueImage[];
  variants: CatalogueVariant[];
}

/** One sellable thing: a product in a particular size. This is what cards show. */
export interface CatalogueItem {
  product: CatalogueProduct;
  isNew: boolean;
  variant: CatalogueVariant;
  image: CatalogueImage | null;
}

const PRODUCT_SELECT = `
  id, slug, name, short_description, description, is_featured, is_best_seller, sort_order, seo_title, seo_description, new_until,
  category:product_categories ( slug, name ),
  images:product_images ( storage_path, alt, sort_order, variant_id ),
  variants:product_variants ( id, sku, name, size_ml, price_kobo, compare_at_kobo, stock, low_stock_threshold, sort_order )
`;

type Row = {
  id: string;
  slug: string;
  name: string;
  short_description: string | null;
  description: string | null;
  is_featured: boolean;
  is_best_seller: boolean;
  new_until: string | null;
  seo_title: string | null;
  seo_description: string | null;
  category: { slug: string; name: string } | null;
  images: { storage_path: string; alt: string; sort_order: number; variant_id: string | null }[];
  variants: {
    id: string;
    sku: string;
    name: string;
    size_ml: number | null;
    price_kobo: number;
    compare_at_kobo: number | null;
    stock: number;
    low_stock_threshold: number;
    sort_order: number;
  }[];
};

function mapProduct(row: Row): CatalogueProduct {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortDescription: row.short_description ?? "",
    description: row.description ?? "",
    isNew: Boolean(row.new_until && new Date(row.new_until).getTime() > Date.now()),
    newUntil: row.new_until,
    isFeatured: row.is_featured,
    isBestSeller: row.is_best_seller,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    category: row.category,
    images: [...row.images]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({
        url: bundledImages[i.storage_path] ?? productImageUrl(i.storage_path),
        alt: i.alt,
        variantId: i.variant_id,
      })),
    variants: [...row.variants]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((v) => ({
        id: v.id,
        sku: v.sku,
        name: v.name,
        sizeMl: v.size_ml,
        priceKobo: v.price_kobo,
        compareAtKobo: v.compare_at_kobo,
        stock: v.stock,
        lowStockThreshold: v.low_stock_threshold,
      })),
  };
}

export function imageForVariant(
  product: CatalogueProduct,
  variantId: string,
): CatalogueImage | null {
  return product.images.find((i) => i.variantId === variantId) ?? product.images[0] ?? null;
}

export function toItems(products: CatalogueProduct[]): CatalogueItem[] {
  return products.flatMap((product) =>
    product.variants.map((variant) => ({
      product,
      isNew: product.isNew,
      variant,
      image: imageForVariant(product, variant.id),
    })),
  );
}

export const getCatalogue = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("status", "active")
    .order("sort_order");
  if (error) throw new Error(`Failed to load catalogue: ${error.message}`);
  return (data as unknown as Row[]).map(mapProduct);
});

export const getProductBySlug = createServerFn({ method: "GET" })
  .validator(z.object({ slug: z.string().min(1).max(120) }))
  .handler(async ({ data: { slug } }) => {
    const { data, error } = await supabase
      .from("products")
      .select(PRODUCT_SELECT)
      .eq("status", "active")
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw new Error(`Failed to load product: ${error.message}`);
    return data ? mapProduct(data as unknown as Row) : null;
  });

/**
 * For pages where products are one section among many (home, shop): never let a
 * catalogue failure take down the whole page — render without products instead.
 */
export async function loadCatalogueSafely(): Promise<{
  products: CatalogueProduct[];
  unavailable: boolean;
}> {
  try {
    return { products: await getCatalogue(), unavailable: false };
  } catch (error) {
    console.error("[catalogue] unavailable:", error);
    return { products: [], unavailable: true };
  }
}
