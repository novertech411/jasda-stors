import { createClient } from "@supabase/supabase-js";
import { STOREFRONT_SUPABASE_URL } from "@/lib/supabase-public-config";

/**
 * SERVER ONLY. Uses the secret key, which bypasses Row Level Security.
 * The vite importProtection rule blocks any client bundle from importing **\/server/**.
 */
export function getSupabaseAdmin() {
  const url = process.env.VITE_SUPABASE_URL || STOREFRONT_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) {
    throw new Error("SUPABASE_SECRET_KEY must be set on the server");
  }
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
