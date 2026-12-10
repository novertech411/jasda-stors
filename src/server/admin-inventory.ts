import type { z } from "zod";
import type { historyInput, movementInput } from "@/lib/admin/operations-input";
import { assertPermission, type AdminUser } from "./admin-auth";
import { AdminActionError } from "./admin-errors";
import { getSupabaseAdmin } from "./supabase-admin";

const MOVEMENT_ERRORS: Record<string, string> = {
  VARIANT_NOT_FOUND: "This size could not be found.",
  QUANTITY_MUST_BE_POSITIVE: "Enter a quantity greater than zero.",
  COUNT_MUST_BE_ZERO_OR_MORE: "Enter a count of zero or more.",
  NOTE_REQUIRED: "Please add a note explaining this change.",
  INVALID_REASON: "Choose a stock movement type.",
};

export async function recordStockMovement(admin: AdminUser, input: z.infer<typeof movementInput>) {
  assertPermission(admin, "inventory.adjust");
  if (input.reason !== "restock" && input.reason !== "return" && !input.note)
    throw new AdminActionError(MOVEMENT_ERRORS.NOTE_REQUIRED);
  const { data, error } = await getSupabaseAdmin().rpc("record_stock_movement", {
    p_variant_id: input.variantId,
    p_reason: input.reason,
    p_quantity: input.quantity,
    p_note: input.note || null,
    p_actor: admin.id,
  });
  if (error) {
    const available = /^INSUFFICIENT_STOCK: only (\d+)/.exec(error.message);
    if (available)
      throw new AdminActionError(`You can't remove more than is in stock (only ${available[1]}).`);
    const message = MOVEMENT_ERRORS[error.message.split(":")[0]];
    if (message) throw new AdminActionError(message);
    throw error;
  }
  return data as number;
}

type MovementRow = {
  id: string;
  variant_id: string;
  delta: number;
  reason: string;
  order_id: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
  variant: { name: string; product: { name: string } | null } | null;
  order: { order_number: string } | null;
};

export async function listStockMovements(admin: AdminUser, input: z.infer<typeof historyInput>) {
  assertPermission(admin, "orders.view");
  const db = getSupabaseAdmin();
  const start = (input.page - 1) * 50;
  let query = db
    .from("inventory_movements")
    .select(
      "id, variant_id, delta, reason, order_id, note, created_by, created_at, variant:product_variants!inner(name, product:products(name)), order:orders(order_number)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + 49);
  if (input.productId) query = query.eq("variant.product_id", input.productId);
  if (input.variantId) query = query.eq("variant_id", input.variantId);
  if (input.reason) query = query.eq("reason", input.reason);
  const { data, error, count } = await query.returns<MovementRow[]>();
  if (error) throw error;
  const emails = new Map<string, Promise<string | null>>();
  return {
    count: count ?? 0,
    rows: await Promise.all(
      data.map(async (movement) => {
        const id = movement.created_by as string | null;
        if (id && !emails.has(id)) {
          emails.set(
            id,
            db.auth.admin.getUserById(id).then(({ data }) => data.user?.email ?? null),
          );
        }
        return { ...movement, actorEmail: id ? ((await emails.get(id)) ?? null) : null };
      }),
    ),
  };
}
