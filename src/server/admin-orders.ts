import { AdminActionError } from "./admin-errors";
import { assertPermission, can, type AdminUser } from "./admin-auth";
import { getSupabaseAdmin } from "./supabase-admin";

/** SERVER ONLY — admin dashboard + order management. */

export const FULFILMENT_STATUSES = [
  "pending_payment",
  "paid",
  "processing",
  "ready_for_dispatch",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;
export type OrderStatus = (typeof FULFILMENT_STATUSES)[number];

/** Lagos is UTC+1 all year (no DST). Returns UTC ISO strings for the start of today / this month in Lagos. */
function lagosBoundaries(now = new Date()) {
  const lagos = new Date(now.getTime() + 60 * 60 * 1000);
  const y = lagos.getUTCFullYear();
  const m = lagos.getUTCMonth();
  const d = lagos.getUTCDate();
  const startOfDay = new Date(Date.UTC(y, m, d) - 60 * 60 * 1000).toISOString();
  const startOfMonth = new Date(Date.UTC(y, m, 1) - 60 * 60 * 1000).toISOString();
  return { startOfDay, startOfMonth };
}

export async function getDashboard(admin: AdminUser) {
  const db = getSupabaseAdmin();
  const { startOfDay, startOfMonth } = lagosBoundaries();
  const showMoney = can(admin.role, "sales.view");

  const [paidMonth, toDispatch, lowStock, recent, attention] = await Promise.all([
    db
      .from("orders")
      .select("total_kobo, paid_at, source")
      .eq("payment_status", "successful")
      .gte("paid_at", startOfMonth),
    db
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("payment_status", "successful")
      .in("status", ["paid", "processing", "ready_for_dispatch"]),
    db
      .from("product_variants")
      .select("id, name, stock, low_stock_threshold, product:products!inner(name, status)")
      .eq("is_active", true)
      .eq("product.status", "active")
      .order("stock"),
    db
      .from("orders")
      .select(
        "id, order_number, first_name, last_name, total_kobo, payment_status, status, source, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(8),
    db
      .from("orders")
      .select("id, order_number, needs_attention")
      .not("needs_attention", "is", null)
      .neq("status", "cancelled")
      .neq("status", "refunded")
      .limit(10),
  ]);
  for (const r of [paidMonth, toDispatch, lowStock, recent, attention]) {
    if (r.error) throw new Error(r.error.message);
  }

  const month = paidMonth.data ?? [];
  const today = month.filter((o) => o.paid_at && o.paid_at >= startOfDay);
  const sum = (xs: { total_kobo: number }[]) => xs.reduce((n, o) => n + o.total_kobo, 0);

  type LowRow = {
    id: string;
    name: string;
    stock: number;
    low_stock_threshold: number;
    product: { name: string };
  };
  const low = ((lowStock.data ?? []) as unknown as LowRow[])
    .filter((v) => v.stock <= v.low_stock_threshold)
    .map((v) => ({
      id: v.id,
      label: `${v.product.name} — ${v.name}`,
      stock: v.stock,
      threshold: v.low_stock_threshold,
    }));

  return {
    showMoney,
    today: { count: today.length, totalKobo: showMoney ? sum(today) : null },
    month: {
      count: month.length,
      totalKobo: showMoney ? sum(month) : null,
      onlineKobo: showMoney ? sum(month.filter((o) => o.source === "online")) : null,
      manualKobo: showMoney ? sum(month.filter((o) => o.source === "manual")) : null,
    },
    toDispatch: toDispatch.count ?? 0,
    lowStock: low,
    attention: attention.data ?? [],
    recent: (recent.data ?? []).map((o) => ({ ...o, total_kobo: showMoney ? o.total_kobo : null })),
  };
}

export interface OrderListQuery {
  q?: string;
  status?: OrderStatus;
  payment?: "pending" | "successful" | "failed" | "abandoned" | "refunded";
  source?: "online" | "manual";
  page?: number;
}

const PAGE_SIZE = 25;

export async function listOrders(query: OrderListQuery) {
  const db = getSupabaseAdmin();
  const page = Math.max(1, query.page ?? 1);
  let req = db
    .from("orders")
    .select(
      "id, order_number, first_name, last_name, email, phone, total_kobo, payment_status, status, source, payment_method, delivery_zone_name, created_at, needs_attention, recorded_by, sales_link:sales_links(name), creation:order_events(actor_email)",
      { count: "exact" },
    )
    .eq("creation.kind", "created")
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (query.status) req = req.eq("status", query.status);
  if (query.payment) req = req.eq("payment_status", query.payment);
  if (query.source) req = req.eq("source", query.source);
  if (query.q) {
    // Strip characters that have meaning in PostgREST filter syntax.
    const q = query.q.replace(/[,()*%\\]/g, " ").trim();
    if (q) {
      req = req.or(
        `order_number.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%,first_name.ilike.%${q}%,last_name.ilike.%${q}%`,
      );
    }
  }

  const { data, error, count } = await req;
  if (error) throw new Error(error.message);
  const emails = new Map<string, Promise<string | null>>();
  const orders = await Promise.all(
    (data ?? []).map(async ({ creation, sales_link, ...order }) => {
      const salesLinkName = (sales_link as unknown as { name: string } | null)?.name ?? null;
      const eventEmail = creation[0]?.actor_email;
      if (eventEmail || !order.recorded_by)
        return { ...order, salesLinkName, recordedByEmail: eventEmail ?? null };
      const id = order.recorded_by as string;
      if (!emails.has(id)) {
        emails.set(
          id,
          db.auth.admin.getUserById(id).then(({ data }) => data.user?.email ?? null),
        );
      }
      return { ...order, salesLinkName, recordedByEmail: (await emails.get(id)) ?? null };
    }),
  );
  return { orders, total: count ?? 0, page, pageSize: PAGE_SIZE };
}

export async function getOrderDetail(id: string) {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("orders")
    .select(
      `*, items:order_items(id, product_name, variant_name, sku, unit_price_kobo, quantity, line_total_kobo),
       payments(reference, status, channel, amount_kobo, gateway_response, paid_at, created_at),
       sales_link:sales_links(name), events:order_events(kind, from_value, to_value, note, actor_email, created_at)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  (data.events as { created_at: string }[]).sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
  let recordedByEmail =
    (data.events as { kind: string; actor_email: string | null }[]).find(
      (event) => event.kind === "created",
    )?.actor_email ?? null;
  if (data.recorded_by && !recordedByEmail) {
    const { data: actor } = await db.auth.admin.getUserById(data.recorded_by);
    recordedByEmail = actor.user?.email ?? null;
  }
  let isFirstOrder = false;
  if (data.customer_id) {
    const { data: earlier, error } = await db
      .from("orders")
      .select("id")
      .eq("customer_id", data.customer_id)
      .eq("payment_status", "successful")
      .lt("paid_at", data.paid_at ?? data.created_at)
      .limit(1);
    if (error) throw error;
    isFirstOrder = earlier.length === 0;
  }
  const { sales_link, ...detail } = data;
  const salesLinkName = (sales_link as unknown as { name: string } | null)?.name ?? null;
  return { ...detail, recordedByEmail, salesLinkName, isFirstOrder };
}

/** Statuses staff may set once an order is paid. Cancel/refund need orders.cancel. */
const FULFIL_FLOW: OrderStatus[] = [
  "paid",
  "processing",
  "ready_for_dispatch",
  "shipped",
  "delivered",
];

export { AdminActionError } from "./admin-errors";

export async function updateOrderStatus(
  admin: AdminUser,
  orderId: string,
  to: OrderStatus,
  note?: string,
) {
  const db = getSupabaseAdmin();
  const { data: order, error } = await db
    .from("orders")
    .select("id, order_number, status, payment_status, stock_committed")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!order) throw new AdminActionError("Order not found.");
  if (order.status === to) return { ok: true };

  const isCancel = to === "cancelled" || to === "refunded";
  if (isCancel) {
    if (!can(admin.role, "orders.cancel"))
      throw new AdminActionError("Only the owner or an admin can cancel or refund.");
    if (order.status === "cancelled" || order.status === "refunded") {
      throw new AdminActionError("This order is already closed.");
    }
  } else {
    if (!can(admin.role, "orders.fulfil"))
      throw new AdminActionError("You don't have permission to do that.");
    if (order.payment_status !== "successful") {
      throw new AdminActionError("This order hasn't been paid yet, so it can't be fulfilled.");
    }
    if (!FULFIL_FLOW.includes(to)) throw new AdminActionError("Invalid status.");
    if (order.status === "cancelled" || order.status === "refunded") {
      throw new AdminActionError("This order is closed and can't be reopened.");
    }
  }

  // Conditional update guards against two admins changing the same order at once.
  const { data: updated, error: uErr } = await db
    .from("orders")
    .update({
      status: to,
      ...(isCancel && order.stock_committed ? { stock_committed: false } : {}),
      ...(to === "refunded" ? { payment_status: "refunded" } : {}),
    })
    .eq("id", order.id)
    .eq("status", order.status)
    .select("id");
  if (uErr) throw new Error(uErr.message);
  if (!updated?.length)
    throw new AdminActionError("Someone else just changed this order. Refresh and try again.");

  // Closing a paid order puts its stock back. Runs only after we won the update above, so never twice.
  if (isCancel && order.stock_committed) {
    const { data: items, error: iErr } = await db
      .from("order_items")
      .select("variant_id, quantity")
      .eq("order_id", order.id);
    if (iErr) throw new Error(iErr.message);
    for (const it of items ?? []) {
      if (!it.variant_id) continue;
      const { error: sErr } = await db.rpc("adjust_stock", {
        p_variant_id: it.variant_id,
        p_delta: it.quantity,
        p_reason: "cancellation",
        p_note: `${order.order_number} ${to}`,
        p_order_id: order.id,
        p_actor: admin.id,
      });
      if (sErr) throw new Error(sErr.message);
    }
  }

  await db.from("order_events").insert({
    order_id: order.id,
    kind: "status",
    from_value: order.status,
    to_value: to,
    note: note || null,
    actor: admin.id,
    actor_email: admin.email,
  });
  return { ok: true };
}

export async function addOrderNote(admin: AdminUser, orderId: string, note: string) {
  assertPermission(admin, "orders.fulfil");
  const db = getSupabaseAdmin();
  const { error } = await db.from("order_events").insert({
    order_id: orderId,
    kind: "note",
    note,
    actor: admin.id,
    actor_email: admin.email,
  });
  if (error) throw new Error(error.message);
  return { ok: true };
}
