import { z } from "zod";

export const id = z.string().uuid();
export const integer = z.number().int().min(0).max(2147483647);
export const slug = z
  .string()
  .trim()
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const productStatus = z.enum(["draft", "active", "archived"]);
export const categoryInput = z.object({ name: z.string().trim().min(1).max(120), slug });
export const imageFormats = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/avif": "avif",
} as const;
export const uploadInput = z.object({
  productId: id,
  fileName: z.string().min(1).max(255),
  contentType: z.enum(["image/webp", "image/jpeg", "image/png", "image/avif"]),
  size: integer.min(1).max(5 * 1024 * 1024),
});
export const imageInput = z.object({
  productId: id,
  path: z.string().max(200),
  alt: z.string().trim().max(500),
  variantId: id.optional(),
});
export const productInput = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(200),
  slug,
  category_id: id.nullable(),
  short_description: z.string().trim(),
  description: z.string().trim(),
  status: productStatus,
  is_featured: z.boolean(),
  is_best_seller: z.boolean(),
  sort_order: z.number().int().min(-2147483648).max(2147483647),
  seo_title: z.string().trim().nullable(),
  seo_description: z.string().trim().nullable(),
  new_until: z.string().datetime().nullable(),
  confirmSlugChange: z.boolean().optional(),
});
export const variantInput = z
  .object({
    id: id.optional(),
    product_id: id,
    name: z.string().trim().min(1).max(120),
    sku: z.string().trim().min(1).max(120),
    size_ml: integer.min(1).nullable(),
    price_kobo: integer.min(100),
    compare_at_kobo: integer.nullable(),
    cost_kobo: integer.nullable().optional(),
    low_stock_threshold: integer,
    is_active: z.boolean(),
    sort_order: productInput.shape.sort_order,
    openingStock: integer.max(100000).optional(),
  })
  .strict()
  .refine((v) => v.compare_at_kobo === null || v.compare_at_kobo > v.price_kobo, {
    message: "Compare-at price must be higher than price.",
  })
  .refine((v) => !v.id || v.openingStock === undefined, {
    message: "Opening stock can only be set when adding a size.",
  });

export const productViews = ["on_site", "hidden", "low_stock", "all"] as const;
export const productListInput = z.object({
  view: z.enum(productViews).default("on_site"),
  q: z.string().trim().max(80).optional(),
});
export const stockAction = z.enum(["restock", "damaged"]);
export const productTabs = ["details", "sizes", "photos", "stock", "visibility"] as const;
