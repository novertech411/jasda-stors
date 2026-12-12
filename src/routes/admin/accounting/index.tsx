import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/admin/AdminShell";
import {
  Field,
  fieldClass,
  actionClass,
  secondaryClass,
  Feedback,
} from "@/components/admin/Fields";
import { DownloadCsv } from "@/components/admin/DownloadCsv";
import { PageSkeleton, AdminError } from "@/components/admin/States";
import { recordsInput, channelLabel, lagosTime, paidBy } from "@/lib/admin/accounting-input";
import { listRecords, exportRecords } from "@/lib/admin/accounting";
import { formatNaira as money } from "@/lib/money";

export const Route = createFileRoute("/admin/accounting/")({
  validateSearch: recordsInput,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listRecords({ data: deps }),
  pendingComponent: PageSkeleton,
  errorComponent: AdminError,
  component: Records,
});
function Filters() {
  const search = Route.useSearch();
  const { names, dates } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const [period, setPeriod] = useState<string>(search.period ?? "month");
  const [error, setError] = useState("");
  return (
    <Panel>
      <form
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          const result = recordsInput.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
          if (!result.success) {
            setError("Check the filters and choose a valid date range.");
            return;
          }
          void navigate({ search: result.data });
        }}
      >
        <Field label="Period">
          <select
            name="period"
            className={fieldClass}
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="today">Today</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
            <option value="last_month">Last month</option>
            <option value="custom">Custom dates</option>
          </select>
        </Field>
        {period === "custom" &&
          (["from", "to"] as const).map((key) => (
            <Field key={key} label={key === "from" ? "From" : "To"}>
              <input
                required
                type="date"
                className={fieldClass}
                name={key}
                defaultValue={dates[key]}
              />
            </Field>
          ))}
        <Field label="Channel">
          <select name="channel" className={fieldClass} defaultValue={search.channel}>
            <option value="all">All channels</option>
            <option value="website">Website</option>
            <option value="in_person">In person</option>
            <option value="sales_link">Sales link</option>
          </select>
        </Field>
        <Field label="Payment method">
          <select name="method" className={fieldClass} defaultValue={search.method}>
            <option value="all">All methods</option>
            <option value="paystack">Paystack</option>
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank transfer</option>
            <option value="pos">POS</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Product">
          <select name="product" className={fieldClass} defaultValue={search.product}>
            <option value="all">All products</option>
            {[
              ...new Set([
                ...names,
                ...(search.product && search.product !== "all" ? [search.product] : []),
              ]),
            ].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Order number, customer or phone">
            <input className={fieldClass} name="q" maxLength={120} defaultValue={search.q} />
          </Field>
        </div>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
          <button className={actionClass}>Apply filters</button>
          <Link to="/admin/accounting" search={{}} className={secondaryClass}>
            Clear
          </Link>
          <Feedback error={error} />
        </div>
      </form>
    </Panel>
  );
}
function Records() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const page = search.page ?? 1;
  const { dates, totals, products, rows } = data;
  const metrics = [
    ["Product sales", money(data.sales)],
    ["Units", data.units],
    ["Orders", data.orderCount],
    ...(totals
      ? [
          ["Delivery fees", money(totals.delivery)],
          ["Discounts", money(totals.discount)],
          ["Total received", money(totals.received)],
        ]
      : []),
  ];
  return (
    <>
      <PageHeader
        title="Records"
        subtitle={dates.from + " – " + dates.to + " · Lagos time"}
        actions={<DownloadCsv load={() => exportRecords({ data: search })} />}
      />
      <div className="grid min-w-0 gap-4 [grid-template-columns:minmax(0,1fr)]">
        <Filters key={JSON.stringify(search)} />
        <Panel className="grid gap-4 text-sm">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            {metrics.map(([label, value]) => (
              <div key={label}>
                <dt className="text-[11px] uppercase tracking-widest text-subtle">{label}</dt>
                <dd className="break-words text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {!totals ? (
            <p className="text-subtle">
              Delivery fees, discounts and total received apply to whole orders and are hidden when
              filtering by product.
            </p>
          ) : (
            <div className="grid gap-2 border-t border-hairline pt-3">
              <div className="flex flex-wrap gap-x-5">
                {data.channels.map((c) => (
                  <span key={c.name}>
                    {c.name} <strong>{money(c.amount)}</strong> ({c.count})
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-x-5">
                {data.methods.map(([label, amount]) => (
                  <span key={label}>
                    {label} · {money(amount)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Panel>
        {products.length > 0 && (
          <Panel title="Top products">
            {products.map((p) => (
              <div
                key={JSON.stringify([p.name, p.size])}
                className="flex flex-wrap justify-between gap-2 border-t border-hairline py-3 text-sm"
              >
                <span>
                  {p.name} · {p.size}
                </span>
                <span className="tabular-nums">
                  {p.units} units · <strong>{money(p.amount)}</strong> ·{" "}
                  {data.sales ? ((p.amount * 100) / data.sales).toFixed(1) : 0}%
                </span>
              </div>
            ))}
          </Panel>
        )}
        {!rows.length ? (
          <Panel>No sales in this period.</Panel>
        ) : (
          <>
            <div className="hidden overflow-x-auto border border-hairline bg-background md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-sand text-xs uppercase">
                  <tr>
                    {[
                      "Date/time (Lagos)",
                      "Order",
                      "Channel",
                      "Paid by",
                      "Customer",
                      "Product",
                      "Size",
                      "Units",
                      "Price",
                      "Amount",
                      "Where",
                    ].map((h) => (
                      <th className="whitespace-nowrap p-3" key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.line_id} className="border-t border-hairline align-top">
                      {cells(r).map((cell, i) => (
                        <td key={i} className="p-3 tabular-nums">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-3 md:hidden">
              {rows.map((r) => {
                const [
                  date,
                  order,
                  channel,
                  method,
                  customer,
                  product,
                  size,
                  units,
                  price,
                  amount,
                  where,
                ] = cells(r);
                return (
                  <Panel key={r.line_id} className="min-w-0 break-words p-3 text-sm">
                    <p className="flex justify-between">
                      {order}
                      <strong>{amount}</strong>
                    </p>
                    <details>
                      <summary className="cursor-pointer">
                        {product} · {size} × {units}
                      </summary>
                      <div className="mt-2 border-t border-hairline pt-2">
                        {date} · {channel} · {method}
                        <p>{customer}</p>
                        {price} each · {where}
                      </div>
                    </details>
                  </Panel>
                );
              })}
            </div>
          </>
        )}
        {(page > 1 || page * data.pageSize < data.count) && (
          <nav className="flex items-center gap-3 text-sm">
            {page > 1 && (
              <Link
                className={secondaryClass}
                to="/admin/accounting"
                search={{ ...search, page: page - 1 }}
              >
                Previous
              </Link>
            )}
            Page {page}
            {page * data.pageSize < data.count && (
              <Link
                className={secondaryClass}
                to="/admin/accounting"
                search={{ ...search, page: page + 1 }}
              >
                Next
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
type Row = Awaited<ReturnType<typeof listRecords>>["rows"][number];
function cells(r: Row) {
  const customer = [r.customer_name, r.customer_phone].filter(Boolean).join(" · ") || "Walk-in";
  return [
    r.sold_on + " " + lagosTime.format(new Date(r.sold_at)),
    <Link
      className="whitespace-nowrap underline"
      to="/admin/orders/$id"
      params={{ id: r.order_id }}
    >
      {r.order_number}
    </Link>,
    channelLabel(r),
    paidBy(r.payment_method, r.payment_channel),
    r.customer_id ? (
      <Link
        className="underline"
        to="/admin/accounting/customers/$id"
        params={{ id: r.customer_id }}
      >
        {customer}
      </Link>
    ) : (
      customer
    ),
    r.product_name,
    r.variant_name,
    r.quantity,
    money(r.unit_price_kobo),
    money(r.line_total_kobo),
    [r.delivery_zone_name, r.city].filter(Boolean).join(", ") || "Collected",
  ];
}
