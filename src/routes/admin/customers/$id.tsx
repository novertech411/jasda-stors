import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/admin/customers/$id")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/admin/accounting/customers/$id", params, replace: true });
  },
});
