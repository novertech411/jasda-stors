import { createServerFn } from "@tanstack/react-start";
import { adminMiddleware } from "./middleware";
import { guard } from "./guard";
import { historyInput, movementInput } from "./operations-input";

export const listStockMovements = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .validator(historyInput)
  .handler(async ({ data, context }) => {
    const server = await import("@/server/admin-inventory");
    return server.listStockMovements(context.admin, data);
  });

export const recordStockMovement = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(movementInput)
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-inventory");
      return server.recordStockMovement(context.admin, data);
    }),
  );
