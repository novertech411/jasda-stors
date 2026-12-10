import { customerName, manualOrderLabel } from "@/lib/admin/order-display";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { z } from "zod";

import { AdminError, PageSkeleton } from "@/components/admin/States";
import { PageHeader, StatusBadge } from "@/components/admin/AdminShell";
import { PAYMENT_LABELS, STATUS_LABELS, listAdminOrders } from "@/lib/admin/orders";
import { formatNaira } from "@/lib/money";

const STATUS_KEYS = Object.keys(STATUS_LABELS) as (keyof typeof STATUS_LABELS)[];

const searchSchema = z.object({
  q: z.string().max(80).optional().catch(undefined),
  status: z
    .enum(STATUS_KEYS as [string, ...string[]])
    .optional()
    .catch(undefined),
  payment: z
    .enum(["pending", "successful", "failed", "abandoned", "refunded"])
    .optional()
    .catch(undefined),
  source: z.enum(["online", "manual"]).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/admin/orders/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) =>
    listAdminOrders({ data: deps as Parameters<typeof listAdminOrders>[0]["data"] }),
  pendingMs: 150,
  pendingMinMs: 300,
  pendingComponent: () => <PageSkeleton variant="list" />,
  errorComponent: AdminError,
  component: OrdersPage,
});

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  });

function OrdersPage() {
  const { orders, total, page, pageSize } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/admin/orders/" });
  const set = (patch: Partial<z.infer<typeof searchSchema>>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, page: undefined }), replace: true });
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle={`${total} order${total === 1 ? "" : "s"} · website and manual sales`}
      />

      <div className="mb-4 flex flex-col gap-3 border border-hairline bg-background p-3 md:flex-row md:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search orders</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input
            type="search"
            defaultValue={search.q ?? ""}
            placeholder="Order number, name, email or phone"
            onKeyDown={(e) => {
              if (e.key === "Enter") set({ q: e.currentTarget.value.trim() || undefined });
            }}
            onBlur={(e) => set({ q: e.currentTarget.value.trim() || undefined })}
            className="w-full border border-hairline py-2 pr-3 pl-9 text-[13px] focus:border-ink focus:outline-none"
          />
        </label>
        <Select
          label="Status"
          value={search.status}
          onChange={(v) => set({ status: v })}
          options={STATUS_KEYS.map((k) => [k, STATUS_LABELS[k]])}
        />
        <Select
          label="Payment"
          value={search.payment}
          onChange={(v) => set({ payment: v as typeof search.payment })}
          options={Object.entries(PAYMENT_LABELS)}
        />
        <Select
          label="Source"
          value={search.source}
          onChange={(v) => set({ source: v as typeof search.source })}
          options={[
            ["online", "Website"],
            ["manual", "Manual"],
          ]}
        />
      </div>

      <div className="overflow-x-auto border border-hairline bg-background">
        <table className="w-full min-w-[760px] text-left text-[13px]">
          <thead className="border-b border-hairline bg-cream text-[10px] uppercase tracking-[0.18em] text-subtle">
            <tr>
              <th className="px-4 py-3 font-bold">Order</th>
              <th className="px-4 py-3 font-bold">Customer</th>
              <th className="px-4 py-3 font-bold">Date</th>
              <th className="px-4 py-3 font-bold">Payment</th>
              <th className="px-4 py-3 font-bold">Status</th>
              <th className="px-4 py-3 text-right font-bold">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-subtle">
                  No orders match.
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="hover:bg-cream">
                  <td className="px-4 py-3">
                    <Link
                      to="/admin/orders/$id"
                      params={{ id: o.id }}
                      className="font-bold underline-offset-4 hover:underline"
                    >
                      {o.order_number}
                    </Link>
                    <span className="ml-2">
                      <StatusBadge
                        value={o.source}
                        label={o.source === "manual" ? manualOrderLabel(o.payment_method) : "Web"}
                      />
                    </span>
                    {o.needs_attention ? (
                      <span className="ml-2 text-red-700" title={o.needs_attention}>
                        ⚠
                      </span>
                    ) : null}
                    {o.salesLinkName ? (
                      <p className="mt-1 text-xs text-subtle">
                        Recorded via Sales link: {o.salesLinkName}
                      </p>
                    ) : (
                      o.recordedByEmail && (
                        <div className="mt-1 text-xs text-subtle">
                          Recorded by {o.recordedByEmail}
                        </div>
                      )
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div>{customerName(o.first_name, o.last_name)}</div>
                    {o.phone && <div className="text-[12px] text-subtle">{o.phone}</div>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-subtle">
                    {fmtDate(o.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      value={o.payment_status}
                      label={PAYMENT_LABELS[o.payment_status] ?? o.payment_status}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      value={o.status}
                      label={STATUS_LABELS[o.status as keyof typeof STATUS_LABELS] ?? o.status}
                    />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatNaira(o.total_kobo)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 ? (
        <div className="mt-4 flex items-center justify-between text-[12px]">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => navigate({ search: (p) => ({ ...p, page: page - 1 }) })}
            className="border border-hairline bg-background px-4 py-2 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-subtle">
            Page {page} of {pages}
          </span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => navigate({ search: (p) => ({ ...p, page: page + 1 }) })}
            className="border border-hairline bg-background px-4 py-2 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      ) : null}
    </>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value?: string;
  onChange: (v: string | undefined) => void;
  options: [string, string][];
}) {
  return (
    <label className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-subtle">
      {label}
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="border border-hairline bg-background px-2 py-2 text-[12px] tracking-normal text-ink normal-case focus:border-ink focus:outline-none"
      >
        <option value="">All</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
