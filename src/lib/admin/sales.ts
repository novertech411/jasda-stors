import { createServerFn } from "@tanstack/react-start";
import { adminMiddleware } from "./middleware";
import { guard } from "./guard";
import { customerLookupInput } from "./customer-input";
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

export const lookupCustomer = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(customerLookupInput)
  .handler(async ({ data, context }) => {
    const server = await import("@/server/admin-sales");
    return server.lookupCustomer(context.admin, data);
  });
