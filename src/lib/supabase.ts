import { createClient } from "@supabase/supabase-js";

import {
  STOREFRONT_SUPABASE_PUBLISHABLE_KEY,
  STOREFRONT_SUPABASE_URL,
} from "./supabase-public-config";

const url = import.meta.env.VITE_SUPABASE_URL || STOREFRONT_SUPABASE_URL;
const publishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || STOREFRONT_SUPABASE_PUBLISHABLE_KEY;

/**
 * Public client — safe in the browser. Row Level Security limits it to the
 * active catalogue. Never use it for orders, payments or stock changes.
 */
export const supabase = createClient(url, publishableKey, {
  auth: { persistSession: typeof window !== "undefined" },
});

export const PRODUCT_IMAGES_BUCKET = "product-images";

export function productImageUrl(storagePath: string): string {
  return `${url}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/${storagePath}`;
}
