import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { AdminError } from "@/components/admin/States";
import { Panel } from "@/components/admin/AdminShell";
const denied = "Only the owner or an admin can see accounting.";

export const Route = createFileRoute("/admin/accounting")({
  beforeLoad: ({ context }) => {
    if (!context.me.permissions.includes("accounting.view")) throw new Error(denied);
  },
  errorComponent: (props) =>
    props.error instanceof Error && props.error.message === denied ? (
      <Panel>{denied}</Panel>
    ) : (
      <AdminError {...props} />
    ),
  component: Accounting,
});
function Accounting() {
  return (
    <>
      <nav
        aria-label="Accounting"
        className="mb-6 flex gap-6 border-b border-hairline text-xs font-semibold uppercase tracking-widest"
      >
        {(["/admin/accounting", "/admin/accounting/customers"] as const).map((to, i) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: !i, includeSearch: false }}
            className="border-b-2 pb-3"
            activeProps={{ className: "border-brand" }}
            inactiveProps={{ className: "border-transparent text-subtle" }}
          >
            {i ? "Customers" : "Records"}
          </Link>
        ))}
      </nav>
      <Outlet />
    </>
  );
}
