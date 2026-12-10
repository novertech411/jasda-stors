import { createServerFn } from "@tanstack/react-start";
import { adminMiddleware } from "./middleware";
import { guard } from "./guard";
import { z } from "zod";
import { saleInput } from "./operations-input";

export const getSaleFormData = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async ({ context }) => {
    const server = await import("@/server/admin-sales");
    return server.getSaleFormData(context.admin);
  });

export const recordManualSale = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(saleInput)
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-sales");
      return server.recordManualSale(context.admin, data);
    }),
  );

export const searchCustomers = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ q: z.string().trim().min(3).max(120) }))
  .handler(async ({ data, context }) => {
    const server = await import("@/server/admin-sales");
    return server.searchCustomers(context.admin, data.q);
  });
