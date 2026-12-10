import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { heardAboutSchema, intendedUseSchema, firstPurchaseSchema } from "./customer-insights";
import { supabase } from "./supabase";
import { siteOrigin } from "@/lib/site-url";

export interface DeliveryZone {
  id: string;
  name: string;
  state: string;
  feeKobo: number;
}

export const getDeliveryZones = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabase
    .from("delivery_zones")
    .select("id, name, state, fee_kobo")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error(`Failed to load delivery zones: ${error.message}`);
  return data.map((z) => ({
    id: z.id,
    name: z.name,
    state: z.state,
    feeKobo: z.fee_kobo,
  })) as DeliveryZone[];
});

const phone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(\+?234|0)[789][01]\d{8}$/, "Enter a valid Nigerian phone number"));

export const checkoutSchema = z.object({
  firstName: z.string().trim().min(1, "Required").max(60),
  lastName: z.string().trim().min(1, "Required").max(60),
  email: z.string().trim().email("Enter a valid email").max(254),
  phone,
  zoneId: z.string().uuid("Choose a delivery area"),
  city: z.string().trim().min(2, "Required").max(80),
  address: z.string().trim().min(5, "Enter your full delivery address").max(300),
  deliveryNotes: z.string().trim().max(500).optional(),
  heardAbout: heardAboutSchema.optional(),
  intendedUse: intendedUseSchema.optional(),
  firstPurchase: firstPurchaseSchema.optional(),
  consentMarketing: z.boolean().default(false),
  consentReplenishment: z.boolean().default(false),
  lines: z
    .array(z.object({ variantId: z.string().uuid(), qty: z.number().int().min(1).max(99) }))
    .min(1, "Your bag is empty")
    .max(20),
});
export type CheckoutForm = z.input<typeof checkoutSchema>;

export const startCheckout = createServerFn({ method: "POST" })
  .validator(checkoutSchema)
  .handler(async ({ data }) => {
    const { createOrderAndStartPayment, CheckoutError } = await import("@/server/orders");
    const { getRequestUrl } = await import("@tanstack/react-start/server");
    try {
      const origin = new URL(getRequestUrl()).origin;
      const result = await createOrderAndStartPayment(data, siteOrigin(origin));
      return { ok: true as const, ...result };
    } catch (e) {
      if (e instanceof CheckoutError) return { ok: false as const, message: e.message };
      console.error("[checkout] failed", e);
      return {
        ok: false as const,
        message: "We couldn't start your payment. Please try again, or message us on WhatsApp.",
      };
    }
  });

export const confirmPayment = createServerFn({ method: "POST" })
  .validator(
    z.object({
      reference: z
        .string()
        .min(6)
        .max(80)
        .regex(/^[A-Za-z0-9-]+$/),
    }),
  )
  .handler(async ({ data: { reference } }) => {
    const { verifyAndSettle, getOrderSummary } = await import("@/server/orders");
    const { getRequestUrl } = await import("@tanstack/react-start/server");
    const siteUrl = siteOrigin(getRequestUrl().href);
    const { outcome } = await verifyAndSettle(reference, siteUrl);
    const order = outcome === "not_found" ? null : await getOrderSummary(reference);
    return { outcome, order };
  });
