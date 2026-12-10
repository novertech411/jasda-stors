import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { guard } from "./guard";
import { adminMiddleware } from "./middleware";

const STATUSES = [
  "pending_payment",
  "paid",
  "processing",
  "ready_for_dispatch",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;

export const STATUS_LABELS: Record<(typeof STATUSES)[number], string> = {
  pending_payment: "Pending payment",
  paid: "Paid",
  processing: "Processing",
  ready_for_dispatch: "Ready for dispatch",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const PAYMENT_LABELS: Record<string, string> = {
  pending: "Pending",
  successful: "Paid",
  failed: "Failed",
  abandoned: "Abandoned",
  refunded: "Refunded",
};

export const getAdminMe = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async ({ context }) => {
    const { permissionsFor, assertPermission } = await import("@/server/admin-auth");
    assertPermission(context.admin, "orders.view");
    return {
      email: context.admin.email,
      role: context.admin.role,
      permissions: permissionsFor(context.admin.role),
    };
  });

export const getAdminDashboard = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async ({ context }) => {
    const { getDashboard } = await import("@/server/admin-orders");
    const { assertPermission } = await import("@/server/admin-auth");
    assertPermission(context.admin, "orders.view");
    return getDashboard(context.admin);
  });

export const listAdminOrders = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .validator(
    z.object({
      q: z.string().max(80).optional(),
      status: z.enum(STATUSES).optional(),
      payment: z.enum(["pending", "successful", "failed", "abandoned", "refunded"]).optional(),
      source: z.enum(["online", "manual"]).optional(),
      page: z.number().int().min(1).max(1000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { assertPermission } = await import("@/server/admin-auth");
    assertPermission(context.admin, "orders.view");
    const { listOrders } = await import("@/server/admin-orders");
    return listOrders(data);
  });

export const getAdminOrder = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .validator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { getOrderDetail } = await import("@/server/admin-orders");
    const { can, assertPermission } = await import("@/server/admin-auth");
    assertPermission(context.admin, "orders.view");
    const order = await getOrderDetail(data.id);
    return order ? { order, canCancel: can(context.admin.role, "orders.cancel") } : null;
  });

export const setAdminOrderStatus = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(
    z.object({
      id: z.string().uuid(),
      status: z.enum(STATUSES),
      note: z.string().trim().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    guard(async () => {
      const { updateOrderStatus } = await import("@/server/admin-orders");
      return updateOrderStatus(context.admin, data.id, data.status, data.note);
    }),
  );

export const addAdminOrderNote = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ id: z.string().uuid(), note: z.string().trim().min(1).max(1000) }))
  .handler(async ({ data, context }) =>
    guard(async () => {
      const { addOrderNote } = await import("@/server/admin-orders");
      return addOrderNote(context.admin, data.id, data.note);
    }),
  );
