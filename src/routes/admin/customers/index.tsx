import { createFileRoute, redirect } from "@tanstack/react-router";
import { customerListInput } from "@/lib/admin/customer-input";
export const Route = createFileRoute("/admin/customers/")({
  validateSearch: customerListInput,
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/admin/accounting/customers", search, replace: true });
  },
});
