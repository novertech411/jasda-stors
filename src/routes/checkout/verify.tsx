import { useEffect } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { CheckCircle2, Clock, Download, XCircle } from "lucide-react";
import { z } from "zod";

import { SiteLayout } from "@/components/jasda/SiteLayout";
import { useCart } from "@/lib/cart";
import { confirmPayment } from "@/lib/checkout";
import { formatNaira } from "@/lib/money";

const WHATSAPP = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) ?? "2348170917228";

export const Route = createFileRoute("/checkout/verify")({
  // Paystack appends ?trxref=…&reference=…
  validateSearch: z.object({
    reference: z.string().optional().catch(undefined),
    trxref: z.string().optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ reference: search.reference ?? search.trxref }),
  loader: async ({ deps: { reference } }) => {
    if (!reference || !/^[A-Za-z0-9-]{6,80}$/.test(reference))
      return { outcome: "not_found" as const, order: null };
    try {
      return await confirmPayment({ data: { reference } });
    } catch (error) {
      console.error("[checkout] confirmation unavailable", error);
      return { outcome: "unavailable" as const, order: null };
    }
  },
  head: () => ({
    meta: [{ title: "Order Status — JASDA Stores" }, { name: "robots", content: "noindex" }],
  }),
  component: VerifyPage,
});

function VerifyPage() {
  const { outcome, order } = Route.useLoaderData();
  const search = Route.useSearch();
  const reference = search.reference ?? search.trxref;
  const { clear, ready } = useCart();
  const router = useRouter();

  const orderNumber = order?.order_number;
  useEffect(() => {
    if (outcome === "paid" && orderNumber && ready) clear();
  }, [outcome, orderNumber, ready, clear]);

  useEffect(() => {
    if (outcome !== "pending") return;
    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;

    const check = async () => {
      attempts += 1;
      try {
        await router.invalidate();
      } finally {
        if (!cancelled && attempts < 12) timer = setTimeout(check, 5000);
      }
    };

    timer = setTimeout(check, 5000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [outcome, reference, router]);

  return (
    <SiteLayout>
      <section className="bg-background py-16 md:py-24">
        <div className="mx-auto max-w-xl px-5 text-center">
          {outcome === "paid" && order ? (
            <>
              <CheckCircle2 className="mx-auto h-10 w-10 text-brand-deep" strokeWidth={1.5} />
              <h1 className="mt-4 font-display text-4xl uppercase tracking-[0.02em] text-ink md:text-5xl">
                Thank you, {order.first_name}
              </h1>
              <p className="mt-3 text-[14px] text-subtle">
                Your payment was received. Your order number is{" "}
                <strong className="text-ink">{order.order_number}</strong>. Keep it for any
                questions about your delivery.
              </p>
              {order.outOfStock ? (
                <p className="mt-4 border border-hairline bg-gold-tint px-4 py-3 text-[13px] text-ink">
                  Part of your order sold out while you were paying. We'll contact you on WhatsApp
                  to arrange a refund or replacement.
                </p>
              ) : null}
            </>
          ) : outcome === "pending" || outcome === "unavailable" ? (
            <>
              <Clock className="mx-auto h-10 w-10 text-subtle" strokeWidth={1.5} />
              <h1 className="mt-4 font-serif text-3xl text-ink">
                {outcome === "pending"
                  ? "Confirming your payment…"
                  : "Payment status temporarily unavailable"}
              </h1>
              <p className="mt-3 text-[14px] text-subtle">
                {outcome === "pending"
                  ? "Bank transfers can take a moment. We’ll check again automatically for up to a minute."
                  : "Check the status again using the same payment reference."}
              </p>
              <button
                type="button"
                onClick={() => void router.invalidate()}
                className="mt-4 text-[13px] font-medium text-brand-deep underline underline-offset-4"
              >
                Check payment status
              </button>
            </>
          ) : outcome === "failed" || outcome === "abandoned" ? (
            <>
              <XCircle className="mx-auto h-10 w-10 text-subtle" strokeWidth={1.5} />
              <h1 className="mt-4 font-serif text-3xl text-ink">
                {outcome === "abandoned" ? "Payment not completed" : "Payment failed"}
              </h1>
              <p className="mt-3 text-[14px] text-subtle">
                You haven't been charged. Your bag is still saved — you can try again.
              </p>
              <Link
                to="/checkout"
                className="mt-6 inline-block bg-ink px-8 py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] text-white hover:bg-brand hover:text-ink"
              >
                Back to Checkout
              </Link>
            </>
          ) : outcome === "problem" ? (
            <>
              <h1 className="font-serif text-3xl text-ink">Your payment needs review</h1>
              <p className="mt-3 text-[14px] text-subtle">
                Send us your receipt on WhatsApp so we can check it against your order.
              </p>
            </>
          ) : (
            <>
              <h1 className="font-serif text-3xl text-ink">We couldn't find that payment</h1>
              <p className="mt-3 text-[14px] text-subtle">
                If you were charged, please message us on WhatsApp with your payment receipt.
              </p>
            </>
          )}

          {order && (outcome === "paid" || outcome === "pending") ? (
            <div className="mt-10 border border-hairline bg-cream p-6 text-left">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.22em] text-ink">
                Order {order.order_number}
              </h2>
              <ul className="mt-3 divide-y divide-hairline text-[13px]">
                {order.items.map((i, idx) => (
                  <li key={idx} className="flex justify-between py-2">
                    <span>
                      {i.product_name} ({i.variant_name}) × {i.quantity}
                    </span>
                    <span>{formatNaira(i.line_total_kobo)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 space-y-1.5 border-t border-hairline pt-3 text-[13px] text-subtle">
                <div className="flex justify-between">
                  <dt>Subtotal</dt>
                  <dd>{formatNaira(order.subtotal_kobo)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Delivery ({order.delivery_zone_name})</dt>
                  <dd>{formatNaira(order.delivery_fee_kobo)}</dd>
                </div>
                <div className="flex justify-between pt-1 text-[15px] font-medium text-ink">
                  <dt>{outcome === "paid" ? "Total paid" : "Order total"}</dt>
                  <dd>{formatNaira(order.total_kobo)}</dd>
                </div>
              </dl>
            </div>
          ) : null}

          {outcome === "paid" && order && reference ? (
            <div className="mt-6 flex flex-col items-center gap-2">
              <a
                href={`/api/receipt/${encodeURIComponent(reference)}`}
                className="inline-flex items-center gap-2 bg-ink px-8 py-4 text-[11px] font-bold uppercase tracking-[0.22em] text-white transition-colors hover:bg-brand hover:text-ink"
              >
                <Download className="h-3.5 w-3.5" /> Download Receipt (PDF)
              </a>
              <a
                href={`/r/${encodeURIComponent(reference)}`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] uppercase tracking-[0.18em] text-subtle underline underline-offset-4 hover:text-ink"
              >
                View receipt
              </a>
            </div>
          ) : null}

          <div className="mt-8 flex flex-wrap justify-center gap-4 text-[11px] font-bold uppercase tracking-[0.2em]">
            <Link to="/shop" className="border-b border-ink pb-1 text-ink hover:text-brand-deep">
              Continue Shopping
            </Link>
            <a
              href={`https://wa.me/${WHATSAPP}${order ? `?text=${encodeURIComponent(`Hello JASDA, about order ${order.order_number}`)}` : ""}`}
              target="_blank"
              rel="noreferrer"
              className="border-b border-ink pb-1 text-ink hover:text-brand-deep"
            >
              WhatsApp Us
            </a>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
