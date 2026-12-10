import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { AdminShell } from "@/components/admin/AdminShell";
import { AdminBootLoader, AdminError } from "@/components/admin/States";
import { getAdminMe } from "@/lib/admin/orders";
import { supabase } from "@/lib/supabase";

const AUTH_PROBLEM = /sign in|session|admin access|permission/i;

/**
 * Admin layout. Runs in the browser only (the session lives in localStorage).
 * This check is for navigation; every admin server function re-verifies the
 * token and role on the server, which is what actually protects the data.
 */
export const Route = createFileRoute("/admin")({
  ssr: false,
  pendingMs: 0, // show the loader immediately instead of a blank screen
  pendingMinMs: 250, // avoid a one-frame flash
  pendingComponent: () => <AdminBootLoader />,
  errorComponent: (props) => (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <AdminError {...props} />
    </div>
  ),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/admin/login" });
    try {
      const me = await getAdminMe();
      return { me };
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      // Only a real auth problem signs you out. Network/server errors show a retry screen.
      if (AUTH_PROBLEM.test(message)) {
        await supabase.auth.signOut();
        throw redirect({ to: "/admin/login", search: { reason: message } });
      }
      throw e;
    }
  },
  head: () => ({
    meta: [{ title: "Admin — JASDA Stores" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { me } = Route.useRouteContext();
  return (
    <AdminShell email={me.email} role={me.role} permissions={me.permissions}>
      <Outlet />
    </AdminShell>
  );
}
