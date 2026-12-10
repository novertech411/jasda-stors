import { heardAboutLabel, intendedUseLabel } from "@/lib/customer-insights";
import { customerName, manualOrderLabel, whatsappNumber } from "@/lib/admin/order-display";
import { manualPaymentLabels } from "@/lib/admin/operations-input";
import { useState } from "react";
import { Link, createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Download, MessageCircle } from "lucide-react";

import { AdminError, PageSkeleton, Spinner } from "@/components/admin/States";
import { PageHeader, Panel, StatusBadge } from "@/components/admin/AdminShell";
import {
  PAYMENT_LABELS,
  STATUS_LABELS,
  addAdminOrderNote,
  getAdminOrder,
  setAdminOrderStatus,
} from "@/lib/admin/orders";
import { formatNaira } from "@/lib/money";

export const Route = createFileRoute("/admin/orders/$id")({
  loader: async ({ params }) => {
    const res = await getAdminOrder({ data: { id: params.id } });
    if (!res) throw notFound();
    return res;
  },
  pendingMs: 150,
  pendingMinMs: 300,
  pendingComponent: () => <PageSkeleton variant="detail" />,
  errorComponent: AdminError,
  component: OrderDetail,
});

type Status = keyof typeof STATUS_LABELS;
const FLOW: Status[] = ["paid", "processing", "ready_for_dispatch", "shipped", "delivered"];

const fmt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-NG", {
        timeZone: "Africa/Lagos",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

function OrderDetail() {
  const { order: o, canCancel } = Route.useLoaderData();
  const router = useRouter();
  const setStatus = useServerFn(setAdminOrderStatus);
  const addNote = useServerFn(addAdminOrderNote);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const status = o.status as Status;
  const paid = o.payment_status === "successful";
  const closed = status === "cancelled" || status === "refunded";
  const nextStep = FLOW[FLOW.indexOf(status) + 1];

  async function change(to: Status, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await setStatus({ data: { id: o.id, status: to } });
      if (res.ok) {
        setMsg({ kind: "ok", text: `Status changed to ${STATUS_LABELS[to]}.` });
        await router.invalidate();
      } else setMsg({ kind: "err", text: res.message });
    } catch (e) {
      setMsg({ kind: "err", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function onNote(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const note = String(new FormData(form).get("note") ?? "").trim();
    if (!note) return;
    setBusy(true);
    try {
      const res = await addNote({ data: { id: o.id, note } });
      if (res.ok) {
        form.reset();
        await router.invalidate();
      } else setMsg({ kind: "err", text: res.message });
    } catch (err) {
      setMsg({ kind: "err", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  const items = o.items as {
    id: string;
    product_name: string;
    variant_name: string;
    sku: string;
    unit_price_kobo: number;
    quantity: number;
    line_total_kobo: number;
  }[];
  const payments = o.payments as {
    reference: string;
    status: string;
    channel: string | null;
    amount_kobo: number;
    gateway_response: string | null;
    paid_at: string | null;
    created_at: string;
  }[];
  const events = o.events as {
    kind: string;
    from_value: string | null;
    to_value: string | null;
    note: string | null;
    actor_email: string | null;
    created_at: string;
  }[];

  return (
    <>
      <Link
        to="/admin/orders"
        className="mb-4 inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-subtle hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Orders
      </Link>
      <PageHeader
        title={o.order_number}
        subtitle={`${o.source === "manual" ? "Manual sale" : "Website order"} · placed ${fmt(o.created_at)}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <StatusBadge
              value={o.payment_status}
              label={PAYMENT_LABELS[o.payment_status] ?? o.payment_status}
            />
            {o.source === "manual" && (
              <StatusBadge value="manual" label={manualOrderLabel(o.payment_method)} />
            )}
            <StatusBadge value={o.status} label={STATUS_LABELS[status] ?? o.status} />
          </div>
        }
      />

      {o.needs_attention ? (
        <p className="mb-6 border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-900">
          ⚠ {o.needs_attention}
        </p>
      ) : null}
      {msg ? (
        <p
          role="status"
          className={
            "mb-6 border px-4 py-3 text-[13px] " +
            (msg.kind === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-red-300 bg-red-50 text-red-800")
          }
        >
          {msg.text}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Panel title="Items">
            <ul className="divide-y divide-hairline text-[13px]">
              {items.map((i) => (
                <li key={i.id} className="flex justify-between gap-4 py-2.5">
                  <span>
                    {i.product_name} ({i.variant_name}){" "}
                    <span className="text-subtle">× {i.quantity}</span>
                    <span className="block text-[11px] text-subtle">
                      {i.sku} · {formatNaira(i.unit_price_kobo)} each
                    </span>
                  </span>
                  <span className="tabular-nums">{formatNaira(i.line_total_kobo)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1.5 border-t border-hairline pt-3 text-[13px]">
              <Row k="Subtotal" v={formatNaira(o.subtotal_kobo)} />
              <Row k={`Delivery (${o.delivery_zone_name})`} v={formatNaira(o.delivery_fee_kobo)} />
              {o.discount_kobo > 0 ? (
                <Row k="Discount" v={`− ${formatNaira(o.discount_kobo)}`} />
              ) : null}
              <div className="flex justify-between pt-1 text-[15px] font-medium">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatNaira(o.total_kobo)}</dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Fulfilment">
            {!paid && !closed ? (
              <p className="text-[13px] text-subtle">
                Waiting for payment. Website orders become paid automatically once Paystack
                confirms.
              </p>
            ) : closed ? (
              <p className="text-[13px] text-subtle">
                This order is {STATUS_LABELS[status].toLowerCase()}.
              </p>
            ) : (
              <>
                <ol className="flex flex-wrap gap-1.5">
                  {FLOW.map((s, idx) => {
                    const done = FLOW.indexOf(status) >= idx;
                    return (
                      <li
                        key={s}
                        className={
                          "px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] " +
                          (done ? "bg-ink text-white" : "bg-sand text-subtle")
                        }
                      >
                        {STATUS_LABELS[s]}
                      </li>
                    );
                  })}
                </ol>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {nextStep ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => change(nextStep)}
                      className="bg-ink px-5 py-3 text-[11px] font-bold uppercase tracking-[0.2em] text-white hover:bg-brand hover:text-ink disabled:opacity-50"
                    >
                      <span className="inline-flex items-center gap-2">
                        {busy ? <Spinner /> : null}
                        Mark as {STATUS_LABELS[nextStep]}
                      </span>
                    </button>
                  ) : (
                    <span className="text-[13px] text-emerald-800">Delivered ✓</span>
                  )}
                  <label className="text-[11px] uppercase tracking-[0.16em] text-subtle">
                    Or set{" "}
                    <select
                      value=""
                      disabled={busy}
                      onChange={(e) => e.target.value && change(e.target.value as Status)}
                      className="ml-1 border border-hairline bg-background px-2 py-2 text-[12px] tracking-normal text-ink normal-case"
                    >
                      <option value="">choose…</option>
                      {FLOW.filter((s) => s !== status).map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </>
            )}
            {canCancel && !closed ? (
              <div className="mt-5 flex flex-wrap gap-3 border-t border-hairline pt-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    change(
                      "cancelled",
                      `Cancel ${o.order_number}?${o.stock_committed ? " Its items will be added back to stock." : ""}`,
                    )
                  }
                  className="border border-red-300 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-red-800 hover:bg-red-50 disabled:opacity-50"
                >
                  Cancel order
                </button>
                {paid ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      change(
                        "refunded",
                        `Mark ${o.order_number} as refunded? Do this AFTER you've sent the money back (Paystack dashboard or bank). Items return to stock.`,
                      )
                    }
                    className="border border-red-300 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-red-800 hover:bg-red-50 disabled:opacity-50"
                  >
                    Mark refunded
                  </button>
                ) : null}
              </div>
            ) : null}
          </Panel>

          <Panel title="History & notes">
            <ol className="space-y-3 text-[13px]">
              <li className="text-subtle">
                <span className="text-ink">Order placed</span> · {fmt(o.created_at)}
              </li>
              {o.paid_at ? (
                <li className="text-subtle">
                  <span className="text-ink">Payment confirmed</span> · {fmt(o.paid_at)}
                </li>
              ) : null}
              {events.map((ev, i) => (
                <li key={i} className="text-subtle">
                  {ev.kind === "status" ? (
                    <span className="text-ink">
                      {STATUS_LABELS[ev.from_value as Status] ?? ev.from_value} →{" "}
                      {STATUS_LABELS[ev.to_value as Status] ?? ev.to_value}
                    </span>
                  ) : (
                    <span className="text-ink">Note: {ev.note}</span>
                  )}
                  {ev.kind === "status" && ev.note ? (
                    <span className="text-ink"> — {ev.note}</span>
                  ) : null}
                  <span>
                    {" "}
                    · {ev.actor_email ?? "system"} · {fmt(ev.created_at)}
                  </span>
                </li>
              ))}
            </ol>
            <form onSubmit={onNote} className="mt-4 flex gap-2">
              <input
                name="note"
                maxLength={1000}
                placeholder="Add a note (e.g. rider name, customer request)"
                className="flex-1 border border-hairline px-3 py-2 text-[13px] focus:border-ink focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="border border-ink px-4 text-[11px] font-bold uppercase tracking-[0.16em] hover:bg-ink hover:text-white disabled:opacity-50"
              >
                Add
              </button>
            </form>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Customer">
            <p className="text-[14px] font-medium">{customerName(o.first_name, o.last_name)}</p>
            {o.email && <p className="mt-1 break-all text-[13px] text-subtle">{o.email}</p>}
            {o.phone && <p className="text-[13px] text-subtle">{o.phone}</p>}
            {o.isFirstOrder && <p className="mt-2 text-sm font-semibold">First order ✓</p>}
            {heardAboutLabel(o.heard_about) && (
              <p className="mt-2 text-sm">Heard about JASDA · {heardAboutLabel(o.heard_about)}</p>
            )}
            {intendedUseLabel(o.intended_use) && (
              <p className="mt-2 text-sm">Intended use · {intendedUseLabel(o.intended_use)}</p>
            )}
            {o.self_reported_first_purchase != null && (
              <p className="mt-2 text-sm">
                Self-reported first purchase · {o.self_reported_first_purchase ? "Yes" : "No"}
              </p>
            )}
            {o.phone && (
              <a
                href={`https://wa.me/${whatsappNumber(o.phone)}?text=${encodeURIComponent(`Hello ${o.first_name}, this is JASDA Stores about your order ${o.order_number}.`)}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-deep hover:text-ink"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp customer
              </a>
            )}
          </Panel>

          <Panel title="Delivery">
            <p className="text-[13px] leading-relaxed">
              {o.address && <span className="block break-words">{o.address}</span>}
              {[o.city, o.state].filter(Boolean).join(", ")}
            </p>
            <p className="mt-2 text-[12px] text-subtle">Zone: {o.delivery_zone_name}</p>
            {o.delivery_notes ? (
              <p className="mt-3 border-l-2 border-brand pl-3 text-[13px]">{o.delivery_notes}</p>
            ) : null}
          </Panel>

          <Panel title="Payment">
            <p className="text-[13px]">
              Method:{" "}
              <strong>
                {o.source === "manual"
                  ? (manualPaymentLabels[o.payment_method as keyof typeof manualPaymentLabels] ??
                    "Other")
                  : "Paystack"}
              </strong>
            </p>
            {o.salesLinkName ? (
              <p className="mt-2 break-words text-sm text-subtle">
                Recorded via Sales link: {o.salesLinkName}
              </p>
            ) : (
              o.recordedByEmail && (
                <p className="mt-1 break-all text-sm text-subtle">
                  Recorded by {o.recordedByEmail}
                </p>
              )
            )}
            {payments.map((p) => (
              <div
                key={p.reference}
                className="mt-3 border-t border-hairline pt-3 text-[12px] text-subtle"
              >
                <p className="break-all text-ink">{p.reference}</p>
                <p>
                  {PAYMENT_LABELS[p.status] ?? p.status}
                  {p.channel ? ` · ${p.channel}` : ""} · {formatNaira(p.amount_kobo)}
                </p>
                {p.gateway_response ? <p>{p.gateway_response}</p> : null}
                <p>{fmt(p.paid_at ?? p.created_at)}</p>
              </div>
            ))}
            {paid && o.payment_reference ? (
              <a
                href={`/r/${encodeURIComponent(o.payment_reference)}`}
                className="mt-4 inline-flex items-center gap-2 bg-ink px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white hover:bg-brand hover:text-ink"
              >
                <Download className="h-3.5 w-3.5" /> Receipt
              </a>
            ) : null}
          </Panel>
        </div>
      </div>
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between text-subtle">
      <dt>{k}</dt>
      <dd className="tabular-nums text-ink">{v}</dd>
    </div>
  );
}

function errorText(e: unknown) {
  const m = e instanceof Error ? e.message : "";
  if (/session|sign in/i.test(m))
    return "Your session has expired. Refresh the page and sign in again.";
  if (/fetch|network/i.test(m))
    return "Can't reach the server. Check your connection and try again.";
  return m || "Something went wrong. Please try again.";
}
