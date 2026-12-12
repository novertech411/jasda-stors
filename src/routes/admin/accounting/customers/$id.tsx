import { channelLabel } from "@/lib/admin/accounting-input";
import { useRef, useState } from "react";
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { PageHeader, Panel } from "@/components/admin/AdminShell";
import { CustomerConsentChips } from "@/components/admin/CustomerConsentChips";
import { Feedback, secondaryClass } from "@/components/admin/Fields";
import { AdminError, PageSkeleton, Spinner } from "@/components/admin/States";
import { changeCustomerConsent, getCustomer } from "@/lib/admin/customers";
import { customerName } from "@/lib/admin/order-display";
import { heardAboutLabel, intendedUseLabel } from "@/lib/customer-insights";
import { formatNaira } from "@/lib/money";

export const Route = createFileRoute("/admin/accounting/customers/$id")({
  loader: async ({ params }) => {
    if (!z.string().uuid().safeParse(params.id).success) throw notFound();
    const result = await getCustomer({ data: { id: params.id } });
    if (!result) throw notFound();
    return result;
  },
  pendingComponent: PageSkeleton,
  errorComponent: AdminError,
  component: Customer,
});

const kinds = [
  ["marketing", "offers"],
  ["replenishment", "reminders"],
] as const;
const sources: Record<string, string> = {
  checkout: "Checkout",
  manual_sale: "Record a sale",
  admin: "Admin",
  customer_request: "Customer request",
};
const date = (value: string) =>
  new Date(value).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  });

function Customer() {
  const { customer, orders, history, purchases } = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function update(kind: (typeof kinds)[number][0], granted: boolean, label: string) {
    if (
      saving.current ||
      !window.confirm(
        `Record that the customer ${granted ? "agreed to" : "asked to stop"} ${label}?`,
      )
    )
      return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await changeCustomerConsent({ data: { id: customer.id, kind, granted } });
      if (!result.ok) setError(result.message);
      else await router.invalidate();
    } catch {
      setError("Could not confirm the change. Refresh to check the current consent.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={customerName(customer.first_name, customer.last_name)}
        actions={
          <Link to="/admin/accounting/customers" className={secondaryClass}>
            Back to customers
          </Link>
        }
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Contact and answers" className="grid min-w-0 gap-2 break-words text-sm">
          {customer.email && <p>Email · {customer.email}</p>}
          {customer.phone && <p>Phone · {customer.phone}</p>}
          <p>How they heard about JASDA · {heardAboutLabel(customer.heard_about) ?? "No answer"}</p>
          <p>
            Had purchased before ·{" "}
            {customer.self_reported_prior_purchase == null
              ? "No answer"
              : customer.self_reported_prior_purchase
                ? "Yes"
                : "No"}
          </p>
          <p>Paid orders · {customer.paid_orders}</p>
          {me.permissions.includes("sales.view") && customer.total_spent_kobo != null && (
            <p>Total spent · {formatNaira(customer.total_spent_kobo)}</p>
          )}
        </Panel>
        <Panel title="Contact preferences" className="grid gap-3">
          <CustomerConsentChips
            offers={customer.marketing_consent}
            reminders={customer.replenishment_consent}
          />
          {kinds.map(([kind, label]) => (
            <div key={kind} className="flex flex-wrap gap-2">
              <button
                disabled={busy}
                type="button"
                className={secondaryClass}
                onClick={() => void update(kind, true, label)}
              >
                Customer agreed to {label}
              </button>
              <button
                disabled={busy}
                type="button"
                className={secondaryClass}
                onClick={() => void update(kind, false, label)}
              >
                Customer asked to stop {label}
              </button>
            </div>
          ))}
          {busy && <Spinner />}
          <Feedback error={error} />
        </Panel>
        <Panel title="Purchase history" className="xl:col-span-2 min-w-0 text-sm">
          <p className="mb-3 font-semibold">
            {customer.paid_orders} orders · {purchases.reduce((sum, row) => sum + row.quantity, 0)}{" "}
            units · {formatNaira(customer.total_spent_kobo)} spent
          </p>
          {purchases.map((r) => (
            <div
              key={r.line_id}
              className="grid gap-1 border-t border-hairline py-3 sm:grid-cols-3"
            >
              <span>
                {r.sold_on} ·{" "}
                <Link className="underline" to="/admin/orders/$id" params={{ id: r.order_id }}>
                  {r.order_number}
                </Link>
              </span>
              <span>
                {r.product_name} · {r.variant_name} × {r.quantity}
              </span>
              <span>
                {formatNaira(r.line_total_kobo)} · {channelLabel(r)}
              </span>
            </div>
          ))}
        </Panel>
        <Panel title="Orders">
          {!orders.length && <p className="text-sm text-subtle">No orders yet.</p>}
          <ul className="divide-y divide-hairline">
            {orders.map((order) => (
              <li className="grid gap-1 py-3 text-sm" key={order.id}>
                <Link
                  to="/admin/orders/$id"
                  params={{ id: order.id }}
                  className="w-fit font-semibold underline"
                >
                  {order.order_number}
                </Link>
                <p className="text-subtle">
                  {date(order.created_at)} · {order.payment_status}
                </p>
                {heardAboutLabel(order.heard_about) && (
                  <p>Heard about JASDA · {heardAboutLabel(order.heard_about)}</p>
                )}
                {intendedUseLabel(order.intended_use) && (
                  <p>Intended use · {intendedUseLabel(order.intended_use)}</p>
                )}
                {order.self_reported_first_purchase != null && (
                  <p>
                    Self-reported first purchase ·{" "}
                    {order.self_reported_first_purchase ? "Yes" : "No"}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Consent history">
          {!history.length && <p className="text-sm text-subtle">No consent changes recorded.</p>}
          <ul className="divide-y divide-hairline">
            {history.map((row) => (
              <li key={row.id} className="grid gap-1 py-3 text-sm">
                <strong>
                  {row.kind === "marketing" ? "Offers" : "Reminders"} ·{" "}
                  {row.granted ? "Agreed" : "Stopped"}
                </strong>
                <p className="text-subtle">
                  {date(row.created_at)} · {sources[row.source] ?? row.source}
                </p>
                <p className="text-subtle">Notice version · {row.notice_version ?? "Unrecorded"}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
