import { z } from "zod";
import { heardAboutSchema, intendedUseSchema } from "@/lib/customer-insights";
import { id, integer } from "./product-input";

export const movementLabels = {
  restock: "Restock (+)",
  return: "Customer return (+)",
  damaged: "Damaged (−)",
  lost: "Lost (−)",
  expired: "Expired (−)",
  stock_count: "Count the shelf",
};

export const historyReasons = [
  "initial",
  "restock",
  "sale",
  "return",
  "adjustment",
  "cancellation",
  "damaged",
  "lost",
  "expired",
  "stock_count",
] as const;

export const historyInput = z.object({
  variantId: id.optional(),
  productId: id.optional(),
  reason: z.enum(historyReasons).optional(),
  page: integer.min(1).max(1000),
});
export const movementInput = z.object({
  variantId: id,
  reason: z.enum(["restock", "return", "damaged", "lost", "expired", "stock_count"]),
  quantity: integer,
  note: z.string().trim().max(500).optional(),
});

export const manualPaymentLabels = {
  cash: "Cash",
  bank_transfer: "Bank transfer",
  pos: "POS",
  other: "Other",
};
export const saleInput = z.object({
  items: z
    .array(
      z.object({
        variantId: id,
        quantity: integer.min(1).max(10000),
        unitPriceKobo: integer.optional(),
      }),
    )
    .min(1)
    .max(50),
  paymentMethod: z.enum(["cash", "bank_transfer", "pos", "other"]),
  fulfilment: z.enum(["collected", "to_deliver"]),
  customerId: id.optional(),
  customer: z
    .object({
      first_name: z.string().trim().max(120).optional(),
      last_name: z.string().trim().max(120).optional(),
      email: z.string().trim().email().max(254).optional(),
      phone: z
        .string()
        .trim()
        .regex(/^[0-9+ ]{7,20}$/)
        .optional(),
      address: z.string().trim().max(350).optional(),
      city: z.string().trim().max(120).optional(),
      state: z.string().trim().max(120).optional(),
      heard_about: heardAboutSchema.optional(),
      intended_use: intendedUseSchema.optional(),
      first_purchase: z.boolean().optional(),
      consent_marketing: z.literal(true).optional(),
      consent_replenishment: z.literal(true).optional(),
    })
    .strict()
    .optional(),
  deliveryZoneId: id.optional(),
  deliveryFeeKobo: integer,
  discountKobo: integer,
  soldAt: z.string().datetime().optional(),
  note: z.string().trim().max(500).optional(),
});

export const linkSaleInput = saleInput
  .omit({
    deliveryFeeKobo: true,
    discountKobo: true,
    soldAt: true,
  })
  .extend({
    items: z
      .array(
        z
          .object({
            variantId: id,
            quantity: integer.min(1).max(10000),
          })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict();
