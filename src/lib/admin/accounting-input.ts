import { z } from "zod";
const day = z.string().date().optional();
export const recordsInput = z
  .object({
    period: z.enum(["today", "week", "month", "last_month", "custom"]).optional(),
    from: day,
    to: day,
    channel: z.enum(["all", "website", "in_person", "sales_link"]).optional(),
    method: z.enum(["all", "paystack", "cash", "bank_transfer", "pos", "other"]).optional(),
    product: z.string().max(500).optional(),
    q: z
      .union([z.string(), z.number()])
      .transform(String)
      .pipe(z.string().trim().max(120))
      .optional(),
    page: z.number().int().positive().max(1000000).optional(),
  })
  .refine(
    (v) => v.period !== "custom" || !!(v.from && v.to && v.from <= v.to),
    "Choose a valid date range.",
  );
export type Filters = z.infer<typeof recordsInput>;
export function periodDates(input: Filters, now = new Date()) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const date = new Date(today + "T00:00:00Z");
  const iso = () => date.toISOString().slice(0, 10);
  let to = today;
  switch (input.period) {
    case "custom":
      return { from: input.from!, to: input.to! };
    case "today":
      break;
    case "week":
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      break;
    case "last_month":
      date.setUTCDate(0);
      to = iso();
      date.setUTCDate(1);
      break;
    default:
      date.setUTCDate(1);
  }
  return { from: iso(), to };
}
export function channelLabel(row: { recorded_via: string; sales_link_name: string | null }) {
  return row.recorded_via === "website"
    ? "Website"
    : row.recorded_via === "sales_link"
      ? "Sales link" + (row.sales_link_name ? ": " + row.sales_link_name : "")
      : "In person";
}
export function paidBy(method: string, channel: string | null) {
  const key = method === "paystack" ? channel || method : method;
  return (
    ({ bank_transfer: "Transfer", pos: "POS", ussd: "USSD" } as Record<string, string>)[key] ??
    key.charAt(0).toUpperCase() + key.slice(1)
  );
}
export const lagosTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Lagos",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
