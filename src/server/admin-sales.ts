import { PRIVACY_NOTICE_VERSION } from "@/lib/customer-insights";
import type { customerLookupInput } from "@/lib/admin/customer-input";
import { normalizeCustomerPhone } from "./admin-customers";
import type { z } from "zod";
import type { saleInput } from "@/lib/admin/operations-input";
import { AdminAuthError, assertPermission, can, type AdminUser } from "./admin-auth";
import { AdminActionError } from "./admin-errors";
import { getSupabaseAdmin } from "./supabase-admin";

type SaleVariant = {
  id: string;
  name: string;
  sku: string;
  price_kobo: number;
  stock: number;
  product: { name: string; images: { storage_path: string; alt: string }[] };
};

export async function getSaleFormData(admin: AdminUser) {
  assertPermission(admin, "sales.record");
  const db = getSupabaseAdmin();
  const [variants, zones] = await Promise.all([
    db
      .from("product_variants")
      .select(
        "id, name, sku, price_kobo, stock, product:products!inner(name, images:product_images(storage_path, alt))",
      )
      .eq("is_active", true)
      .eq("product.status", "active")
      .order("sort_order", { referencedTable: "product.images" })
      .limit(1, { referencedTable: "product.images" })
      .order("product(name)")
      .order("sort_order")
      .returns<SaleVariant[]>(),
    db.from("delivery_zones").select("id, name, fee_kobo").eq("is_active", true).order("name"),
  ]);
  if (variants.error || zones.error) throw variants.error ?? zones.error;
  return { variants: variants.data ?? [], zones: zones.data ?? [] };
}

const SALE_ERRORS: Record<string, string> = {
  EMPTY_SALE: "Add an item to record a sale.",
  TOO_MANY_LINES: "A sale can have up to 50 sizes.",
  DUPLICATE_ITEM: "Combine quantities for the same size on one line.",
  BAD_QUANTITY: "Enter a quantity between 1 and 10,000.",
  BAD_PRICE: "Enter a price greater than zero.",
  VARIANT_NOT_FOUND: "One of the selected sizes could not be found.",
  BAD_PAYMENT_METHOD: "Choose a payment method.",
  BAD_HEARD_ABOUT: "Choose a valid answer for how the customer heard about JASDA.",
  BAD_INTENDED_USE: "Choose a valid intended use.",
  BAD_FULFILMENT: "Choose how the customer will receive the order.",
  SOLD_AT_IN_FUTURE: "The sale time cannot be more than five minutes in the future.",
  BAD_DISCOUNT: "The discount must leave a total greater than zero.",
  BAD_DELIVERY_FEE: "Enter a delivery fee of zero or more.",
  "22003": "The sale amount is too large.",
};

export async function recordManualSale(admin: AdminUser, input: z.infer<typeof saleInput>) {
  assertPermission(admin, "sales.record");
  if (
    (input.items.some((item) => item.unitPriceKobo !== undefined) || input.discountKobo > 0) &&
    !can(admin.role, "products.edit")
  )
    throw new AdminAuthError("Only the owner can change prices or give discounts.", 403);
  const collected = input.fulfilment === "collected";
  const { data, error } = await getSupabaseAdmin().rpc("record_manual_sale", {
    p_items: input.items.map((item) => ({
      variant_id: item.variantId,
      quantity: item.quantity,
      unit_price_kobo: item.unitPriceKobo,
    })),
    p_payment_method: input.paymentMethod,
    p_fulfilment: input.fulfilment,
    p_customer: input.customer
      ? {
          ...input.customer,
          consent_marketing:
            input.customer.email || input.customer.phone
              ? input.customer.consent_marketing
              : undefined,
          consent_replenishment:
            input.customer.email || input.customer.phone
              ? input.customer.consent_replenishment
              : undefined,
          notice_version: PRIVACY_NOTICE_VERSION,
        }
      : null,
    p_delivery_fee_kobo: collected ? 0 : input.deliveryFeeKobo,
    p_delivery_zone_id: collected ? null : (input.deliveryZoneId ?? null),
    p_discount_kobo: input.discountKobo,
    p_sold_at: input.soldAt ?? null,
    p_note: input.note || null,
    p_actor: admin.id,
    p_actor_email: admin.email,
  });
  if (error) {
    if (error.message.startsWith("INSUFFICIENT_STOCK: "))
      throw new AdminActionError(error.message.slice("INSUFFICIENT_STOCK: ".length));
    const message = SALE_ERRORS[error.message.split(":")[0]] ?? SALE_ERRORS[error.code];
    if (message) throw new AdminActionError(message);
    throw error;
  }
  const sale = (data as { order_id: string; order_number: string; payment_reference: string }[])[0];
  return {
    orderId: sale.order_id,
    orderNumber: sale.order_number,
    receiptUrl: "/api/receipt/" + sale.payment_reference,
  };
}

export async function lookupCustomer(admin: AdminUser, input: z.infer<typeof customerLookupInput>) {
  assertPermission(admin, "sales.record");
  const db = getSupabaseAdmin();
  const email = input.email?.toLowerCase();
  const query = () =>
    db.from("customer_summary").select("first_name,last_name,paid_orders,last_order_at");
  if (email) {
    const { data, error } = await query().eq("email", email).maybeSingle();
    if (error) throw error;
    if (data) return data;
  }
  const phone = await normalizeCustomerPhone(db, input.phone);
  if (!phone) return null;
  let match = query().eq("phone_key", phone);
  if (email) match = match.is("email", null);
  const { data, error } = await match
    .order("email", { nullsFirst: true })
    .order("last_order_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}
