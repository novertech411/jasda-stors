import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { linkSaleInput } from "@/lib/admin/operations-input";
import { salesPin, salesToken } from "./sales-link-input";

export const unlockSell = createServerFn({ method: "POST" })
  .validator(z.object({ token: salesToken, pin: salesPin }))
  .handler(async ({ data }) => (await import("@/server/sell")).unlockSell(data.token, data.pin));

export const getSellSession = createServerFn({ method: "POST" })
  .validator(z.object({ token: salesToken }))
  .handler(async ({ data }) => (await import("@/server/sell")).getSellSession(data.token));

export const getSellFormData = createServerFn({ method: "POST" })
  .validator(salesToken)
  .handler(async ({ data }) => (await import("@/server/sell")).getSellFormData(data));

export const searchSellCustomers = createServerFn({ method: "POST" })
  .validator(z.object({ token: salesToken, q: z.string().trim().min(3).max(120) }))
  .handler(async ({ data }) =>
    (await import("@/server/sell")).searchSellCustomers(data.token, data.q),
  );

export const recordSellSale = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    // Catch both the UI and RPC price field names before any data reaches the database.
    if (
      typeof input === "object" &&
      input &&
      "items" in input &&
      Array.isArray(input.items) &&
      input.items.some(
        (item) =>
          item &&
          typeof item === "object" &&
          ("unit_price_kobo" in item || "unitPriceKobo" in item),
      )
    ) {
      throw new Error("PRICE_OVERRIDE_NOT_ALLOWED");
    }
    return linkSaleInput.extend({ token: salesToken }).parse(input);
  })
  .handler(async ({ data: { token, ...sale } }) =>
    (await import("@/server/sell")).recordSellSale(token, sale),
  );

export const lockSell = createServerFn({ method: "POST" })
  .validator(salesToken)
  .handler(async ({ data }) => (await import("@/server/sell")).lockSell(data));
