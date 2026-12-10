import { createMiddleware } from "@tanstack/react-start";

import { supabase } from "../supabase";

/**
 * Attach the signed-in admin's access token to every admin server function call,
 * then verify it (and the admin_users role) on the server.
 * Server handlers read the verified admin from `context.admin`.
 */
export const adminMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
  })
  .server(async ({ next }) => {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const { requireAdmin } = await import("@/server/admin-auth");
    const admin = await requireAdmin(getRequestHeader("authorization"));
    return next({ context: { admin } });
  });
