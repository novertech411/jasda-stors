import { allRows, csv, decimal } from "./admin-csv";
import { heardAboutLabel } from "@/lib/customer-insights";
import type { z } from "zod";
import type { consentInput, customerListInput } from "@/lib/admin/customer-input";
import { PRIVACY_NOTICE_VERSION } from "@/lib/customer-insights";
import { assertPermission, type AdminUser } from "./admin-auth";
import { AdminActionError } from "./admin-errors";
import { getSupabaseAdmin } from "./supabase-admin";

const PAGE_SIZE = 25;
const summaryColumns =
  "id, phone_key, first_order_at, online_orders, manual_orders, total_spent_kobo, first_name, last_name, email, phone, heard_about, self_reported_prior_purchase, paid_orders, last_order_at, marketing_consent, replenishment_consent";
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
  phone_key: string | null;
  first_order_at: string | null;
  online_orders: number | null;
  manual_orders: number | null;
  total_spent_kobo: number;
};

export async function normalizeCustomerPhone(
  db: ReturnType<typeof getSupabaseAdmin>,
  phone?: string,
) {
  if (!phone) return null;
  const { data, error } = await db.rpc("normalize_ng_phone", { p: phone });
  if (error) throw error;
  return data as string | null;
}

type Input = z.infer<typeof customerListInput>;
async function customerPage(admin: AdminUser, input: Input, offset: number, end: number) {
  assertPermission(admin, "accounting.view");
  const db = getSupabaseAdmin();
  const sort = input.sort ?? "last";
  const column = {
    last: "last_order_at",
    name: "first_name",
    spent: "total_spent_kobo",
    orders: "paid_orders",
  }[sort];
  let query = db
    .from("customer_summary")
    .select(summaryColumns, { count: "exact" })
    .order(column, { ascending: sort === "name", nullsFirst: false })
    .order("last_name")
    .order("id")
    .range(offset, end);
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

export function listCustomers(admin: AdminUser, input: Input) {
  const offset = ((input.page ?? 1) - 1) * PAGE_SIZE;
  return customerPage(admin, input, offset, offset + PAGE_SIZE - 1);
}
export async function exportCustomers(admin: AdminUser, input: Input) {
  const customers = await allRows(
    async (start, end) => (await customerPage(admin, input, start, end)).customers,
  );
  const day = (value: string | null) =>
    value ? new Date(value).toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" }) : "";
  const consent = (value: boolean | null) => (value == null ? "" : value ? "Yes" : "No");
  return {
    filename: "jasda-customers.csv",
    content: csv([
      [
        "Name",
        "Phone",
        "Email",
        "Orders",
        "Total spent (NGN)",
        "First order",
        "Last order",
        "Online orders",
        "In-person orders",
        "Heard about",
        "Offers consent",
        "Reminders consent",
      ],
      ...customers.map((c) => [
        [c.first_name, c.last_name].filter(Boolean).join(" "),
        c.phone,
        c.email,
        c.paid_orders,
        decimal(c.total_spent_kobo),
        day(c.first_order_at),
        day(c.last_order_at),
        c.online_orders ?? 0,
        c.manual_orders ?? 0,
        heardAboutLabel(c.heard_about),
        consent(c.marketing_consent),
        consent(c.replenishment_consent),
      ]),
    ]),
  };
}
export async function getCustomer(admin: AdminUser, id: string) {
  assertPermission(admin, "accounting.view");
  const db = getSupabaseAdmin();
  const [customer, orders, history, purchases] = await Promise.all([
    db
      .from("customer_summary")
      .select(summaryColumns)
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
    allRows(async (start, end) => {
      const { data, error } = await db
        .from("sales_ledger")
        .select(
          "line_id,sold_on,order_id,order_number,product_name,variant_name,quantity,line_total_kobo,recorded_via,sales_link_name",
        )
        .eq("customer_id", id)
        .order("sold_at", { ascending: false })
        .order("line_id")
        .range(start, end);
      if (error) throw error;
      return data;
    }),
  ]);
  if (customer.error || orders.error || history.error)
    throw customer.error ?? orders.error ?? history.error;
  return customer.data
    ? { purchases, customer: customer.data, orders: orders.data ?? [], history: history.data ?? [] }
    : null;
}

export async function changeCustomerConsent(admin: AdminUser, input: z.infer<typeof consentInput>) {
  assertPermission(admin, "accounting.view");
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
