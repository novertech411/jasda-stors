import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { accountingMiddleware } from "./accounting";
import { guard } from "./guard";
import { consentInput, customerListInput } from "./customer-input";

export const listCustomers = createServerFn({ method: "GET" })
  .middleware([accountingMiddleware])
  .validator(customerListInput)
  .handler(async ({ data, context }) => {
    const server = await import("@/server/admin-customers");
    return server.listCustomers(context.admin, data);
  });

export const getCustomer = createServerFn({ method: "GET" })
  .middleware([accountingMiddleware])
  .validator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const server = await import("@/server/admin-customers");
    return server.getCustomer(context.admin, data.id);
  });

export const changeCustomerConsent = createServerFn({ method: "POST" })
  .middleware([accountingMiddleware])
  .validator(consentInput)
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-customers");
      return server.changeCustomerConsent(context.admin, data);
    }),
  );
export const exportCustomers = createServerFn({ method: "GET" })
  .middleware([accountingMiddleware])
  .validator(customerListInput)
  .handler(async ({ context, data }) => {
    const server = await import("@/server/admin-customers");
    return server.exportCustomers(context.admin, data);
  });
