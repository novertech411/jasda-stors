import { createClient } from "@supabase/supabase-js";

/**
 * SERVER ONLY. Uses the secret key, which bypasses Row Level Security.
 * The vite importProtection rule blocks any client bundle from importing **\/server/**.
 */
export function getSupabaseAdmin() {
  const url = process.env.VITE_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    throw new Error("VITE_SUPABASE_URL and SUPABASE_SECRET_KEY must be set on the server");
  }
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
