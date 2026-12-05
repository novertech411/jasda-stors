import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

if (!url || !publishableKey) {
  throw new Error("VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set");
}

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
