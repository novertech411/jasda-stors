import { PRIVACY_NOTICE_VERSION } from "@/lib/customer-insights";
import { normalizeCustomerPhone } from "./admin-customers";
import type { z } from "zod";
import type { linkSaleInput, saleInput } from "@/lib/admin/operations-input";
import { AdminAuthError, assertPermission, can, type AdminUser } from "./admin-auth";
import { AdminActionError } from "./admin-errors";
import { getSupabaseAdmin } from "./supabase-admin";
import { siteOrigin } from "@/lib/site-url";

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
  return readSaleFormData();
}

export async function readSaleFormData() {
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
  CUSTOMER_NOT_FOUND: "That customer no longer exists. Search again.",
  PRICE_OVERRIDE_NOT_ALLOWED: "Sales links use list prices.",
  BAD_DELIVERY_ZONE: "Choose an active delivery zone.",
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
    p_customer: saleCustomer(input),
    p_delivery_fee_kobo: collected ? 0 : input.deliveryFeeKobo,
    p_delivery_zone_id: collected ? null : (input.deliveryZoneId ?? null),
    p_discount_kobo: input.discountKobo,
    p_sold_at: input.soldAt ?? null,
    p_note: input.note || null,
    p_actor: admin.id,
    p_actor_email: admin.email,
  });
  if (error) throwSaleError(error);
  return saleReceipt(data);
}

export function saleCustomer(
  input: Pick<z.infer<typeof linkSaleInput>, "customerId" | "customer">,
) {
  const { customerId, customer } = input;
  if (!customerId && !customer) return null;
  const canConsent = Boolean(customerId || customer?.email || customer?.phone);
  return {
    ...customer,
    customer_id: customerId,
    consent_marketing: canConsent ? customer?.consent_marketing : undefined,
    consent_replenishment: canConsent ? customer?.consent_replenishment : undefined,
    notice_version: PRIVACY_NOTICE_VERSION,
  };
}

export function throwSaleError(error: { message: string; code: string }): never {
  if (error.message.startsWith("INSUFFICIENT_STOCK: "))
    throw new AdminActionError(error.message.slice("INSUFFICIENT_STOCK: ".length));
  const message = SALE_ERRORS[error.message.split(":")[0]] ?? SALE_ERRORS[error.code];
  if (message) throw new AdminActionError(message);
  throw error;
}

export function saleReceipt(
  data: { order_id: string; order_number: string; payment_reference: string }[],
) {
  const sale = data[0];
  return {
    orderId: sale.order_id,
    orderNumber: sale.order_number,
    reference: sale.payment_reference,
    siteUrl: siteOrigin(),
  };
}

export async function searchCustomers(admin: AdminUser, q: string) {
  assertPermission(admin, "sales.record");
  const db = getSupabaseAdmin();
  const term = q.replace(/[,()"*%_\\]/g, " ").trim();
  if (term.length < 3) return [];
  const phoneKey = /^[\d+\s.-]+$/.test(term) ? await normalizeCustomerPhone(db, term) : null;
  let query = db
    .from("customer_summary")
    .select("id,first_name,last_name,email,phone,paid_orders,last_order_at");
  if (phoneKey) {
    query = query.eq("phone_key", phoneKey);
  } else {
    for (const part of term.split(/\s+/)) {
      query = query.or(
        `first_name.ilike.%${part}%,last_name.ilike.%${part}%,email.ilike.%${part}%,phone.ilike.%${part}%`,
      );
    }
  }
  const { data, error } = await query
    .order("last_order_at", { ascending: false, nullsFirst: false })
    .order("id")
    .limit(8);
  if (error) throw error;
  return Promise.all(
    data.map(async (customer) => {
      const { data: address, error } = await db
        .from("orders")
        .select("address,city")
        .eq("customer_id", customer.id)
        .not("address", "is", null)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return {
        id: customer.id as string,
        name: [customer.first_name, customer.last_name].filter(Boolean).join(" "),
        phone: customer.phone as string | null,
        email: customer.email as string | null,
        address: address?.address as string | null | undefined,
        city: address?.city as string | null | undefined,
      };
    }),
  );
}
