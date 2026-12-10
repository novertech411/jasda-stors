import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { PageHeader } from "@/components/admin/AdminShell";
import { AdminError, PageSkeleton } from "@/components/admin/States";
import { SaleForm, type RecordedSale, type SaleDraft } from "@/components/sales/SaleForm";
import { SaleSuccess } from "@/components/sales/SaleSuccess";
import { getSaleFormData, recordManualSale, searchCustomers } from "@/lib/admin/sales";

export const Route = createFileRoute("/admin/sales/new")({
  loader: () => getSaleFormData(),
  pendingComponent: PageSkeleton,
  errorComponent: AdminError,
  component: RecordSale,
});
const search = (q: string) => searchCustomers({ data: { q } });
const record = (data: SaleDraft) => recordManualSale({ data });
function RecordSale() {
  const data = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const [success, setSuccess] = useState<{ sale: RecordedSale; phone?: string }>();
  if (success)
    return (
      <SaleSuccess
        {...success}
        admin
        onAgain={() => {
          void router.invalidate().then(() => setSuccess(undefined));
        }}
      />
    );
  return (
    <>
      <PageHeader title="Record a sale" />
      <SaleForm
        mode="admin"
        data={data}
        allowPricing={me.permissions.includes("products.edit")}
        search={search}
        record={record}
        onRecorded={(sale, phone) => setSuccess({ sale, phone })}
        onExpired={() => {}}
      />
    </>
  );
}
