import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { customerName } from "./admin/order-display";
import { receiptPaymentLabel } from "./receipt-display";
import { siteOrigin } from "@/lib/site-url";

export const receiptReference = z
  .string()
  .min(6)
  .max(80)
  .regex(/^[A-Za-z0-9-]+$/);

export const getPublicReceipt = createServerFn({ method: "GET" })
  .validator(receiptReference)
  .handler(async ({ data: reference }) => {
    const { getRequestUrl, setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    setResponseHeader("Referrer-Policy", "no-referrer");
    setResponseHeader("X-Robots-Tag", "noindex");
    const { getReceiptData } = await import("@/server/orders");
    const order = await getReceiptData(reference);
    if (!order || !order.paid_at) return null;
    const url = new URL("/r/" + encodeURIComponent(reference), siteOrigin(getRequestUrl().href));
    return {
      reference,
      url: url.href,
      host: url.host,
      orderNumber: order.order_number as string,
      paidAt: order.paid_at as string,
      method: receiptPaymentLabel(order.source, order.payment_method, order.channel),
      customer: customerName(order.first_name, order.last_name),
      phone: order.phone as string | null,
      address: order.address ? [order.address, order.city].filter(Boolean).join(", ") : null,
      zone: order.delivery_zone_name as string | null,
      subtotal: order.subtotal_kobo as number,
      delivery: order.delivery_fee_kobo as number,
      discount: order.discount_kobo as number,
      total: order.total_kobo as number,
      items: order.items.map((item) => ({
        product: item.product_name as string,
        variant: item.variant_name as string,
        quantity: item.quantity as number,
        price: item.unit_price_kobo as number,
        amount: item.line_total_kobo as number,
      })),
    };
  });
