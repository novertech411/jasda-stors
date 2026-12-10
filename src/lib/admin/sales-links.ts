import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { salesLinkId, salesPin } from "@/lib/sales-link-input";
import { adminMiddleware } from "./middleware";
import { guard } from "./guard";

export const listSalesLinks = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async ({ context }) =>
    guard(async () => {
      const server = await import("@/server/admin-sales-links");
      return server.listSalesLinks(context.admin);
    }),
  );
export const createSalesLink = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ name: z.string().trim().min(1).max(60), pin: salesPin }))
  .handler(async ({ context, data }) =>
    guard(async () => {
      const server = await import("@/server/admin-sales-links");
      const { getRequestUrl, setResponseHeader } = await import("@tanstack/react-start/server");
      setResponseHeader("Cache-Control", "private, no-store");
      return server.createSalesLink(context.admin, data.name, data.pin, getRequestUrl().origin);
    }),
  );
export const changeSalesLinkPin = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ id: salesLinkId, pin: salesPin }))
  .handler(async ({ context, data }) =>
    guard(async () => {
      const server = await import("@/server/admin-sales-links");
      return server.changeSalesLinkPin(context.admin, data.id, data.pin);
    }),
  );
export const changeSalesLinkActive = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ id: salesLinkId, active: z.boolean() }))
  .handler(async ({ context, data }) =>
    guard(async () => {
      const server = await import("@/server/admin-sales-links");
      return server.changeSalesLinkActive(context.admin, data.id, data.active);
    }),
  );
