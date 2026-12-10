import { randomBytes } from "node:crypto";

import { PRIVACY_NOTICE_VERSION } from "@/lib/customer-insights";

import { initializeTransaction, verifyTransaction, type PaystackTransaction } from "./paystack";
import { getSupabaseAdmin } from "./supabase-admin";

/** Errors with a message that is safe to show the customer. */
export class CheckoutError extends Error {}

export interface CheckoutInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  zoneId: string;
  city: string;
  address: string;
  deliveryNotes?: string;
  heardAbout?: string;
  intendedUse?: string;
  firstPurchase?: boolean;
  consentMarketing?: boolean;
  consentReplenishment?: boolean;
  lines: { variantId: string; qty: number }[];
}

/**
 * Create the order from TRUSTED database prices, then initialise a Paystack
 * transaction for exactly that total. Returns Paystack's hosted checkout URL.
 */
export async function createOrderAndStartPayment(input: CheckoutInput, origin: string) {
  const db = getSupabaseAdmin();

  // Merge duplicate lines from a tampered cart.
  const qtyByVariant = new Map<string, number>();
  for (const l of input.lines)
    qtyByVariant.set(l.variantId, (qtyByVariant.get(l.variantId) ?? 0) + l.qty);
  const variantIds = [...qtyByVariant.keys()];

  const [{ data: variants, error: vErr }, { data: zone, error: zErr }] = await Promise.all([
    db
      .from("product_variants")
      .select("id, sku, name, price_kobo, stock, is_active, product:products!inner(name, status)")
      .in("id", variantIds),
    db
      .from("delivery_zones")
      .select("id, name, state, fee_kobo, is_active")
      .eq("id", input.zoneId)
      .maybeSingle(),
  ]);
  if (vErr) throw new Error(`variants: ${vErr.message}`);
  if (zErr) throw new Error(`zone: ${zErr.message}`);
  if (!zone || !zone.is_active) throw new CheckoutError("Please choose a valid delivery area.");

  type V = {
    id: string;
    sku: string;
    name: string;
    price_kobo: number;
    stock: number;
    is_active: boolean;
    product: { name: string; status: string };
  };
  const byId = new Map((variants as unknown as V[]).map((v) => [v.id, v]));

  const items = variantIds.map((id) => {
    const v = byId.get(id);
    const qty = qtyByVariant.get(id)!;
    if (!v || !v.is_active || v.product.status !== "active") {
      throw new CheckoutError(
        "An item in your bag is no longer available. Please review your bag.",
      );
    }
    if (v.stock < qty) {
      throw new CheckoutError(
        v.stock === 0
          ? `${v.product.name} (${v.name}) is sold out. Please remove it from your bag.`
          : `Only ${v.stock} of ${v.product.name} (${v.name}) left. Please reduce the quantity.`,
      );
    }
    return {
      variant_id: v.id,
      product_name: v.product.name,
      variant_name: v.name,
      sku: v.sku,
      unit_price_kobo: v.price_kobo,
      quantity: qty,
      line_total_kobo: v.price_kobo * qty,
    };
  });

  const subtotal = items.reduce((n, i) => n + i.line_total_kobo, 0);
  const deliveryFee = zone.fee_kobo;
  const discount = 0; // coupons arrive in a later stage
  const total = subtotal + deliveryFee - discount;
  const email = input.email.trim().toLowerCase();

  const { data: customerId, error: cErr } = await db.rpc("resolve_customer", {
    p_email: email,
    p_phone: input.phone,
    p_first_name: input.firstName,
    p_last_name: input.lastName,
    p_heard_about: input.heardAbout ?? null,
    p_said_bought_before: input.firstPurchase == null ? null : !input.firstPurchase,
  });
  if (cErr || !customerId)
    throw new Error(cErr ? `customer: ${cErr.message}` : "Could not resolve checkout customer.");

  const { data: order, error: oErr } = await db
    .from("orders")
    .insert({
      customer_id: customerId,
      email,
      first_name: input.firstName,
      last_name: input.lastName,
      phone: input.phone,
      state: zone.state,
      city: input.city,
      address: input.address,
      heard_about: input.heardAbout ?? null,
      intended_use: input.intendedUse ?? null,
      self_reported_first_purchase: input.firstPurchase ?? null,
      delivery_notes: input.deliveryNotes || null,
      delivery_zone_id: zone.id,
      delivery_zone_name: zone.name,
      subtotal_kobo: subtotal,
      delivery_fee_kobo: deliveryFee,
      discount_kobo: discount,
      total_kobo: total,
    })
    .select("id, order_number")
    .single();
  if (oErr) throw new Error(`order: ${oErr.message}`);

  if (input.consentMarketing || input.consentReplenishment) {
    try {
      const { error } = await db.rpc("record_consents", {
        p_customer_id: customerId,
        p_order_id: order.id,
        p_marketing: input.consentMarketing ? true : null,
        p_replenishment: input.consentReplenishment ? true : null,
        p_source: "checkout",
        p_notice_version: PRIVACY_NOTICE_VERSION,
        p_actor: null,
      });
      if (error)
        console.error("[checkout] consent recording failed", {
          orderId: order.id,
          code: error.code,
        });
    } catch {
      console.error("[checkout] consent recording request failed", { orderId: order.id });
    }
  }

  const { error: iErr } = await db
    .from("order_items")
    .insert(items.map((i) => ({ ...i, order_id: order.id })));
  if (iErr) throw new Error(`order items: ${iErr.message}`);

  // Unique per attempt; Paystack rejects re-used references.
  const reference = `${order.order_number}-${randomBytes(8).toString("hex")}`;

  const { error: pErr } = await db
    .from("payments")
    .insert({ order_id: order.id, reference, amount_kobo: total });
  if (pErr) throw new Error(`payment: ${pErr.message}`);
  const { error: rErr } = await db
    .from("orders")
    .update({ payment_reference: reference })
    .eq("id", order.id);
  if (rErr) throw new Error(`order reference: ${rErr.message}`);

  const tx = await initializeTransaction({
    email,
    amountKobo: total,
    reference,
    callbackUrl: new URL("/checkout/verify", origin).href,
    metadata: { order_id: order.id, order_number: order.order_number },
  });

  return { authorizationUrl: tx.authorization_url, orderNumber: order.order_number as string };
}

/**
 * Ask Paystack (never the browser) what happened to a payment, and record it.
 * Safe to call any number of times, from the redirect page or the webhook.
 */
export async function verifyAndSettle(reference: string, siteUrl?: string) {
  const db = getSupabaseAdmin();

  const { data: order, error: lookupError } = await db
    .from("orders")
    .select("id, payment_status")
    .eq("payment_reference", reference)
    .maybeSingle();
  if (lookupError) throw new Error(`payment lookup: ${lookupError.message}`);
  if (!order) return { outcome: "not_found" as const };
  if (order.payment_status === "successful") return { outcome: "paid" as const };

  let tx: PaystackTransaction;
  try {
    tx = await verifyTransaction(reference);
  } catch (e) {
    console.error("[paystack] verify failed", reference, e);
    return { outcome: "pending" as const };
  }

  if (tx.status === "success") {
    const { data, error } = await db.rpc("settle_successful_payment", {
      p_reference: reference,
      p_amount_kobo: tx.amount,
      p_currency: tx.currency,
      p_channel: tx.channel,
      p_paid_at: tx.paid_at ?? new Date().toISOString(),
      p_raw: tx,
    });
    if (error) throw new Error(`settle: ${error.message}`);
    if (data === "amount_mismatch") return { outcome: "problem" as const };
    if (data === "not_found") return { outcome: "not_found" as const };
    if (data !== "settled" && data !== "already_settled") {
      throw new Error("Unexpected payment settlement result");
    }
    if (siteUrl) {
      try {
        const { sendReceiptEmailOnce } = await import("./receipt-email");
        await sendReceiptEmailOnce(reference, siteUrl);
      } catch (error) {
        console.error("[checkout] receipt email failed after payment settlement", error);
      }
    }
    return { outcome: "paid" as const };
  }

  if (tx.status === "failed" || tx.status === "abandoned") {
    await db
      .from("payments")
      .update({
        status: tx.status,
        gateway_response: tx.gateway_response,
        verified_at: new Date().toISOString(),
        raw: tx,
      })
      .eq("reference", reference)
      .eq("status", "pending");
    await db
      .from("orders")
      .update({ payment_status: tx.status })
      .eq("id", order.id)
      .eq("payment_status", "pending");
    return { outcome: tx.status };
  }

  return { outcome: "pending" as const };
}

/** Minimal, non-sensitive order summary for the confirmation page. */
export async function getOrderSummary(reference: string) {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("orders")
    .select(
      "order_number, first_name, payment_status, status, subtotal_kobo, delivery_fee_kobo, discount_kobo, total_kobo, delivery_zone_name, needs_attention, items:order_items(product_name, variant_name, quantity, line_total_kobo)",
    )
    .eq("payment_reference", reference)
    .maybeSingle();
  if (error) throw new Error(`order summary: ${error.message}`);
  if (!data) return null;
  const { needs_attention, ...rest } = data;
  return { ...rest, outOfStock: Boolean(needs_attention?.startsWith("PAID BUT OUT OF STOCK")) };
}

/** Everything a receipt needs — only for orders whose payment has been verified. */
export async function getReceiptData(reference: string) {
  const db = getSupabaseAdmin();
  const { data } = await db
    .from("orders")
    .select(
      "order_number, source, payment_method, first_name, last_name, email, phone, state, city, address, delivery_zone_name, subtotal_kobo, delivery_fee_kobo, discount_kobo, total_kobo, payment_status, payment_reference, paid_at, items:order_items(product_name, variant_name, quantity, unit_price_kobo, line_total_kobo), payments(channel, status)",
    )
    .eq("payment_reference", reference)
    .maybeSingle();
  if (!data || data.payment_status !== "successful" || !data.paid_at) return null;
  const channel =
    (data.payments as { channel: string | null; status: string }[]).find(
      (p) => p.status === "successful",
    )?.channel ?? null;
  return { ...data, channel };
}
export type ReceiptData = NonNullable<Awaited<ReturnType<typeof getReceiptData>>>;
