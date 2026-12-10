import type { z } from "zod";
import type { consentInput, customerListInput } from "@/lib/admin/customer-input";
import { PRIVACY_NOTICE_VERSION } from "@/lib/customer-insights";
import { assertPermission, can, type AdminUser } from "./admin-auth";
import { AdminActionError } from "./admin-errors";
import { getSupabaseAdmin } from "./supabase-admin";

const PAGE_SIZE = 25;
const summaryColumns =
  "id, first_name, last_name, email, phone, heard_about, self_reported_prior_purchase, paid_orders, last_order_at, marketing_consent, replenishment_consent";
type CustomerSummary = {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  heard_about: string | null;
  self_reported_prior_purchase: boolean | null;
  paid_orders: number;
  last_order_at: string | null;
  marketing_consent: boolean | null;
  replenishment_consent: boolean | null;
  total_spent_kobo?: number;
};

function summarySelect(admin: AdminUser) {
  return can(admin.role, "sales.view") ? summaryColumns + ", total_spent_kobo" : summaryColumns;
}

export async function normalizeCustomerPhone(
  db: ReturnType<typeof getSupabaseAdmin>,
  phone?: string,
) {
  if (!phone) return null;
  const { data, error } = await db.rpc("normalize_ng_phone", { p: phone });
  if (error) throw error;
  return data as string | null;
}

export async function listCustomers(admin: AdminUser, input: z.infer<typeof customerListInput>) {
  assertPermission(admin, "orders.view");
  const db = getSupabaseAdmin();
  const page = input.page ?? 1;
  const offset = (page - 1) * PAGE_SIZE;
  let query = db
    .from("customer_summary")
    .select(summarySelect(admin), { count: "exact" })
    .order("last_order_at", { ascending: false, nullsFirst: false })
    .order("id")
    .range(offset, offset + PAGE_SIZE - 1);
  if (input.heardAbout) query = query.eq("heard_about", input.heardAbout);
  if (input.offers) query = query.eq("marketing_consent", true);
  if (input.reminders) query = query.eq("replenishment_consent", true);
  if (input.returning) query = query.gte("paid_orders", 2);
  if (input.q) {
    const search = input.q.replace(/[,()"*%_\\]/g, " ").trim();
    const phone = /^[\d+\s().-]+$/.test(input.q) ? await normalizeCustomerPhone(db, input.q) : null;
    if (phone) {
      query = query.eq("phone_key", phone);
    } else {
      for (const part of search.split(/\s+/).filter(Boolean)) {
        query = query.or(
          `first_name.ilike.%${part}%,last_name.ilike.%${part}%,email.ilike.%${part}%,phone.ilike.%${part}%`,
        );
      }
    }
  }
  const { data, error, count } = await query.returns<CustomerSummary[]>();
  if (error) throw error;
  return { customers: data, total: count ?? 0, pageSize: PAGE_SIZE };
}

export async function getCustomer(admin: AdminUser, id: string) {
  assertPermission(admin, "orders.view");
  const db = getSupabaseAdmin();
  const [customer, orders, history] = await Promise.all([
    db
      .from("customer_summary")
      .select(summarySelect(admin))
      .eq("id", id)
      .returns<CustomerSummary[]>()
      .maybeSingle(),
    db
      .from("orders")
      .select(
        "id,order_number,created_at,payment_status,heard_about,intended_use,self_reported_first_purchase",
      )
      .eq("customer_id", id)
      .order("created_at", { ascending: false })
      .order("id"),
    db
      .from("customer_consents")
      .select("id,kind,granted,source,notice_version,created_at")
      .eq("customer_id", id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
  ]);
  if (customer.error || orders.error || history.error)
    throw customer.error ?? orders.error ?? history.error;
  return customer.data
    ? { customer: customer.data, orders: orders.data ?? [], history: history.data ?? [] }
    : null;
}

export async function changeCustomerConsent(admin: AdminUser, input: z.infer<typeof consentInput>) {
  assertPermission(admin, "orders.view");
  const db = getSupabaseAdmin();
  const { data, error: lookupError } = await db
    .from("customers")
    .select("id")
    .eq("id", input.id)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (!data) throw new AdminActionError("Customer could not be found.");
  const { error } = await db.rpc("record_consents", {
    p_customer_id: input.id,
    p_order_id: null,
    p_marketing: input.kind === "marketing" ? input.granted : null,
    p_replenishment: input.kind === "replenishment" ? input.granted : null,
    p_source: input.granted ? "admin" : "customer_request",
    p_notice_version: PRIVACY_NOTICE_VERSION,
    p_actor: admin.id,
  });
  if (error) throw error;
  return null;
}
