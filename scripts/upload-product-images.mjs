// Upload the seed product images from src/assets to the "product-images" bucket.
// Usage: node --env-file=.env.local scripts/upload-product-images.mjs
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const { VITE_SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret } = process.env;
if (!url || !secret) throw new Error("VITE_SUPABASE_URL and SUPABASE_SECRET_KEY must be set");

const supabase = createClient(url, secret, { auth: { persistSession: false } });

const { error: bucketError } = await supabase.storage.createBucket("product-images", {
  public: true,
  fileSizeLimit: 5 * 1024 * 1024,
  allowedMimeTypes: ["image/webp", "image/jpeg", "image/png", "image/avif"],
});
if (bucketError && !/already exists/i.test(bucketError.message)) throw bucketError;

// local file -> storage path (sizes mapped from the packaging in each photo)
const files = {
  "src/assets/product.webp": "pure-virgin-coconut-oil/hero.webp",
  "src/assets/1.webp": "pure-virgin-coconut-oil/500ml.webp", // tall screw-cap bottle
  "src/assets/3.webp": "pure-virgin-coconut-oil/100ml.webp", // squeeze tube
  "src/assets/2.webp": "pure-virgin-coconut-oil/30ml.webp", // nozzle bottle
};

for (const [local, path] of Object.entries(files)) {
  const body = await readFile(local);
  const { error } = await supabase.storage
    .from("product-images")
    .upload(path, body, { contentType: "image/webp", upsert: true, cacheControl: "31536000" });
  console.log(error ? `  FAIL ${path}: ${error.message}` : `  ok   ${path}`);
  if (error) process.exitCode = 1;
}
