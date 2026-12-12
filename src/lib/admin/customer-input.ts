import { z } from "zod";
import { heardAboutSchema } from "@/lib/customer-insights";

export const customerLookupInput = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+ ]{7,20}$/)
    .optional(),
  email: z.string().trim().email().max(254).optional(),
});
export const customerListInput = z.object({
  sort: z.enum(["last", "spent", "orders", "name"]).optional(),
  q: z.string().trim().max(120).optional(),
  heardAbout: heardAboutSchema.optional(),
  offers: z.boolean().optional(),
  reminders: z.boolean().optional(),
  returning: z.boolean().optional(),
  page: z.number().int().min(1).max(10000).optional(),
});
export const consentInput = z.object({
  id: z.string().uuid(),
  kind: z.enum(["marketing", "replenishment"]),
  granted: z.boolean(),
});
