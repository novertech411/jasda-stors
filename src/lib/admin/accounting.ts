import { createServerFn, createMiddleware } from "@tanstack/react-start";
import { adminMiddleware } from "./middleware";
import { recordsInput } from "./accounting-input";

export const accountingMiddleware = createMiddleware({ type: "function" })
  .middleware([adminMiddleware])
  .server(async ({ context, next }) => {
    const { can } = await import("@/server/admin-auth");
    if (!can(context.admin.role, "accounting.view"))
      throw new Response("Only the owner or an admin can see accounting.", { status: 403 });
    return next();
  });
export const listRecords = createServerFn({ method: "GET" })
  .middleware([accountingMiddleware])
  .validator(recordsInput)
  .handler(async ({ context, data }) => {
    const server = await import("@/server/admin-accounting");
    return server.listRecords(context.admin, data);
  });
export const exportRecords = createServerFn({ method: "GET" })
  .middleware([accountingMiddleware])
  .validator(recordsInput)
  .handler(async ({ context, data }) => {
    const server = await import("@/server/admin-accounting");
    return server.exportRecords(context.admin, data);
  });
