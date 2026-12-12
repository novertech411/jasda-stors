import { periodDates, paidBy, lagosTime, type Filters } from "@/lib/admin/accounting-input";
import { assertPermission, type AdminUser } from "./admin-auth";
import { getSupabaseAdmin } from "./supabase-admin";
import { allRows, csv, decimal } from "./admin-csv";

type Summary = {
  order_id: string;
  source: string;
  payment_method: string;
  payment_channel: string | null;
  product_name: string;
  variant_name: string;
  quantity: number;
  line_total_kobo: number;
};
type Line = Summary & {
  line_id: string;
  sold_at: string;
  sold_on: string;
  order_number: string;
  recorded_via: string;
  sales_link_name: string | null;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  sku: string | null;
  unit_price_kobo: number;
  delivery_zone_name: string | null;
  city: string | null;
  state: string | null;
};
type Order = { delivery_fee_kobo: number; discount_kobo: number; total_kobo: number };
const summary =
  "order_id,source,payment_method,payment_channel,product_name,variant_name,quantity,line_total_kobo";
const columns =
  summary +
  ",line_id,sold_at,sold_on,order_number,recorded_via,sales_link_name,customer_id,customer_name,customer_phone,unit_price_kobo,delivery_zone_name,city";
const pageSize = 50;

async function queries(admin: AdminUser, f: Filters) {
  assertPermission(admin, "accounting.view");
  const db = getSupabaseAdmin();
  const dates = periodDates(f);
  const q = f.q?.replace(/[,()"*%_\\]/g, " ").trim();
  let phone = "";
  if (f.q && /^[\d+\s().-]+$/.test(f.q)) {
    const { data, error } = await db.rpc("normalize_ng_phone", { p: f.q });
    if (error) throw error;
    phone = data ?? "";
  }
  function fetchRows<T>(table: "sales_ledger" | "paid_orders", select: string) {
    return async (start: number, end: number) => {
      let query = db.from(table).select(select).gte("sold_on", dates.from).lte("sold_on", dates.to);
      if (f.channel === "sales_link") query = query.eq("recorded_via", "sales_link");
      if (f.channel === "website" || f.channel === "in_person")
        query = query.eq("source", f.channel === "website" ? "online" : "manual");
      if (f.method && f.method !== "all") query = query.eq("payment_method", f.method);
      if (f.product && f.product !== "all" && table === "sales_ledger")
        query = query.eq("product_name", f.product);
      if (q) {
        const terms = [
          `order_number.ilike.%${q}%`,
          `customer_name.ilike.%${q}%`,
          `customer_phone.ilike.%${q}%`,
        ];
        if (phone) {
          // Match formatted local and international numbers, including spaces and dashes.
          const digits = phone.replace(/^234(?=\d{10}$)/, "");
          terms.push(`customer_phone.ilike.%${digits.split("").join("%")}%`);
        }
        query = query.or(terms.join(","));
      }
      const { data, error } = await query
        .order("sold_at", { ascending: false })
        .order(table === "sales_ledger" ? "line_id" : "order_id")
        .range(start, end)
        .returns<T[]>();
      if (error) throw error;
      return data;
    };
  }
  return { db, dates, fetchRows };
}

export async function listRecords(admin: AdminUser, f: Filters) {
  const { db, dates, fetchRows } = await queries(admin, f);
  const offset = ((f.page ?? 1) - 1) * pageSize;
  const filtered = !!f.product && f.product !== "all";
  // Replace chunked totals with an aggregate RPC if sales volume grows.
  const [lines, rows, orders, names] = await Promise.all([
    allRows(fetchRows<Summary>("sales_ledger", summary)),
    fetchRows<Line>("sales_ledger", columns)(offset, offset + pageSize - 1),
    filtered
      ? null
      : allRows(fetchRows<Order>("paid_orders", "delivery_fee_kobo,discount_kobo,total_kobo")),
    allRows(async (start, end) => {
      const { data, error } = await db
        .from("sales_ledger")
        .select("product_name")
        .gte("sold_on", dates.from)
        .lte("sold_on", dates.to)
        .order("line_id")
        .range(start, end);
      if (error) throw error;
      return data.map((r) => String(r.product_name));
    }),
  ]);
  const products = new Map<string, { name: string; size: string; units: number; amount: number }>();
  const methods = new Map<string, number>(
    ["Card", "Cash", "Transfer", "POS"].map((key) => [key, 0]),
  );
  const channels = ["Website", "In person"].map((name) => ({
    name,
    amount: 0,
    ids: new Set<string>(),
  }));
  let sales = 0,
    units = 0;
  for (const line of lines) {
    const amount = line.line_total_kobo;
    sales += amount;
    units += line.quantity;
    const channel = channels[line.source === "online" ? 0 : 1];
    channel.amount += amount;
    channel.ids.add(line.order_id);
    const method = paidBy(line.payment_method, line.payment_channel);
    methods.set(method, (methods.get(method) ?? 0) + amount);
    const key = JSON.stringify([line.product_name, line.variant_name]);
    const product = products.get(key) ?? {
      name: line.product_name,
      size: line.variant_name,
      units: 0,
      amount: 0,
    };
    product.units += line.quantity;
    product.amount += amount;
    products.set(key, product);
  }
  return {
    dates,
    rows,
    pageSize,
    count: lines.length,
    names: [...new Set(names)].sort(),
    sales,
    units,
    orderCount: orders?.length ?? new Set(lines.map((l) => l.order_id)).size,
    totals: orders?.reduce(
      (t, o) => ({
        delivery: t.delivery + o.delivery_fee_kobo,
        discount: t.discount + o.discount_kobo,
        received: t.received + o.total_kobo,
      }),
      { delivery: 0, discount: 0, received: 0 },
    ),
    channels: channels.map((c) => ({ name: c.name, amount: c.amount, count: c.ids.size })),
    methods: Array.from(methods),
    products: Array.from(products.values()).sort((a, b) => b.amount - a.amount),
  };
}
export async function exportRecords(admin: AdminUser, f: Filters) {
  const { dates, fetchRows } = await queries(admin, f);
  const rows = await allRows(
    fetchRows<Line>("sales_ledger", columns + ",customer_email,sku,state"),
  );
  return {
    filename: `jasda-sales_${dates.from}_to_${dates.to}.csv`,
    content: csv([
      [
        "Date",
        "Time",
        "Order",
        "Channel",
        "Recorded via",
        "Payment method",
        "Payment channel",
        "Customer",
        "Phone",
        "Email",
        "Product",
        "Size",
        "SKU",
        "Units",
        "Unit price (NGN)",
        "Amount (NGN)",
        "Delivery zone",
        "City",
        "State",
      ],
      ...rows.map((r) => [
        r.sold_on,
        lagosTime.format(new Date(r.sold_at)),
        r.order_number,
        r.source === "online" ? "Website" : "In person",
        r.recorded_via,
        r.payment_method,
        r.payment_channel,
        r.customer_name,
        r.customer_phone,
        r.customer_email,
        r.product_name,
        r.variant_name,
        r.sku,
        r.quantity,
        decimal(r.unit_price_kobo),
        decimal(r.line_total_kobo),
        r.delivery_zone_name,
        r.city,
        r.state,
      ]),
    ]),
  };
}
