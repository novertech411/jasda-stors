import { customerName } from "@/lib/admin/order-display";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";

import { AdminError, PageSkeleton } from "@/components/admin/States";
import { PageHeader, Panel, StatusBadge } from "@/components/admin/AdminShell";
import { PAYMENT_LABELS, STATUS_LABELS, getAdminDashboard } from "@/lib/admin/orders";
import { formatNaira } from "@/lib/money";

export const Route = createFileRoute("/admin/")({
  loader: () => getAdminDashboard(),
  pendingMs: 150,
  pendingMinMs: 300,
  pendingComponent: () => <PageSkeleton variant="dashboard" />,
  errorComponent: AdminError,
  component: Dashboard,
});

function Dashboard() {
  const d = Route.useLoaderData();

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Figures use Lagos time (WAT). Only paid orders count as sales."
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        <Stat
          label="Sales today"
          value={d.today.totalKobo != null ? formatNaira(d.today.totalKobo) : `${d.today.count}`}
          sub={`${d.today.count} order${d.today.count === 1 ? "" : "s"}`}
        />
        <Stat
          label="Sales this month"
          value={d.month.totalKobo != null ? formatNaira(d.month.totalKobo) : `${d.month.count}`}
          sub={`${d.month.count} order${d.month.count === 1 ? "" : "s"}`}
        />
        <Stat
          label="To dispatch"
          value={String(d.toDispatch)}
          sub="paid, not yet shipped"
          href="/admin/orders?status=paid"
          highlight={d.toDispatch > 0}
        />
        <Stat
          label="Low stock"
          value={String(d.lowStock.length)}
          sub="sizes at or below alert level"
          highlight={d.lowStock.length > 0}
        />
      </div>

      {d.month.onlineKobo != null ? (
        <p className="mt-3 text-[12px] text-subtle">
          This month: website {formatNaira(d.month.onlineKobo)} · manual{" "}
          {formatNaira(d.month.manualKobo ?? 0)}
        </p>
      ) : null}

      {d.attention.length > 0 ? (
        <div className="mt-6 border border-red-300 bg-red-50 p-4">
          <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.18em] text-red-900">
            <AlertTriangle className="h-4 w-4" /> Needs attention
          </p>
          <ul className="mt-2 space-y-1 text-[13px] text-red-900">
            {d.attention.map((o) => (
              <li key={o.id}>
                <Link to="/admin/orders/$id" params={{ id: o.id }} className="font-bold underline">
                  {o.order_number}
                </Link>{" "}
                — {o.needs_attention}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="Recent orders" className="lg:col-span-2">
          {d.recent.length === 0 ? (
            <p className="text-[13px] text-subtle">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {d.recent.map((o) => (
                <li key={o.id}>
                  <Link
                    to="/admin/orders/$id"
                    params={{ id: o.id }}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-[13px] hover:bg-cream"
                  >
                    <span className="w-20 font-bold">{o.order_number}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {customerName(o.first_name, o.last_name)}
                    </span>
                    <StatusBadge
                      value={o.payment_status}
                      label={PAYMENT_LABELS[o.payment_status] ?? o.payment_status}
                    />
                    <StatusBadge
                      value={o.status}
                      label={STATUS_LABELS[o.status as keyof typeof STATUS_LABELS] ?? o.status}
                    />
                    {o.total_kobo != null ? (
                      <span className="w-24 text-right">{formatNaira(o.total_kobo)}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/admin/orders"
            className="mt-4 inline-block text-[11px] uppercase tracking-[0.18em] underline underline-offset-4"
          >
            All orders
          </Link>
        </Panel>

        <Panel title="Low stock">
          <Link
            to="/admin/products"
            search={{ view: "low_stock" }}
            className="mb-3 inline-block text-sm underline"
          >
            View low stock →
          </Link>
          {d.lowStock.length === 0 ? (
            <p className="text-[13px] text-subtle">All sizes are above their alert level.</p>
          ) : (
            <ul className="space-y-2 text-[13px]">
              {d.lowStock.map((v) => (
                <li key={v.id} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">{v.label}</span>
                  <span
                    className={
                      v.stock === 0 ? "font-bold text-red-700" : "font-bold text-brand-deep"
                    }
                  >
                    {v.stock === 0 ? "Sold out" : `${v.stock} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function Stat({
  label,
  value,
  sub,
  href,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  href?: string;
  highlight?: boolean;
}) {
  const body = (
    <div
      className={
        "h-full border bg-background p-4 " + (highlight ? "border-brand" : "border-hairline")
      }
    >
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-subtle">{label}</p>
      <p className="mt-2 text-2xl font-medium tabular-nums text-ink md:text-[28px]">{value}</p>
      <p className="mt-1 text-[12px] text-subtle">{sub}</p>
    </div>
  );
  return href ? (
    <a href={href} className="block transition-opacity hover:opacity-80">
      {body}
    </a>
  ) : (
    body
  );
}
