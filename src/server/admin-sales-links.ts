import { AdminActionError } from "./admin-errors";
import { assertPermission, type AdminUser } from "./admin-auth";
import { getSupabaseAdmin } from "./supabase-admin";
import { siteOrigin } from "@/lib/site-url";

function assertRpc(error: { message: string; code: string } | null) {
  if (!error) return;
  if (error.message.startsWith("PIN_MUST_BE_6_DIGITS"))
    throw new AdminActionError("Enter exactly 6 digits.");
  if (error.message.startsWith("LINK_NOT_FOUND"))
    throw new AdminActionError("That sales link could not be found.");
  throw new AdminActionError("Could not update the sales link. Refresh and try again.");
}

type LinkRow = {
  id: string;
  name: string;
  is_active: boolean;
  locked_until: string | null;
  created_at: string;
  last_used_at: string | null;
  sales: { count: number }[];
};

export async function listSalesLinks(admin: AdminUser) {
  assertPermission(admin, "saleslinks.manage");
  const { data, error } = await getSupabaseAdmin()
    .from("sales_links")
    .select("id,name,is_active,locked_until,created_at,last_used_at,sales:orders(count)")
    .order("created_at", { ascending: false })
    .returns<LinkRow[]>();
  if (error) throw error;
  return data.map(({ sales, ...link }) => ({ ...link, salesCount: sales[0]?.count ?? 0 }));
}

export async function createSalesLink(admin: AdminUser, name: string, pin: string, origin: string) {
  assertPermission(admin, "saleslinks.manage");
  const { data, error } = await getSupabaseAdmin().rpc("create_sales_link", {
    p_name: name,
    p_pin: pin,
    p_actor: admin.id,
  });
  assertRpc(error);
  const row = (data as { token: string }[])[0];
  return { url: new URL("/sell/" + row.token, siteOrigin(origin)).href };
}

export async function changeSalesLinkPin(admin: AdminUser, id: string, pin: string) {
  assertPermission(admin, "saleslinks.manage");
  const { error } = await getSupabaseAdmin().rpc("set_sales_link_pin", {
    p_link_id: id,
    p_pin: pin,
  });
  assertRpc(error);
  return null;
}

export async function changeSalesLinkActive(admin: AdminUser, id: string, active: boolean) {
  assertPermission(admin, "saleslinks.manage");
  const { error } = await getSupabaseAdmin().rpc("set_sales_link_active", {
    p_link_id: id,
    p_active: active,
  });
  assertRpc(error);
  return null;
}
