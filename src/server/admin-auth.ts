import { getSupabaseAdmin } from "./supabase-admin";

/** SERVER ONLY — resolve and authorise the admin making a request. */

export type AdminRole = "owner" | "admin" | "staff";

export interface AdminUser {
  id: string;
  email: string;
  role: AdminRole;
}

/** What each role may do. Staff: day-to-day operations only. */
const PERMISSIONS = {
  "orders.view": ["owner", "admin", "staff"],
  "orders.fulfil": ["owner", "admin", "staff"], // processing → delivered
  "orders.cancel": ["owner", "admin"], // cancel / refund (returns stock)
  "sales.view": ["owner", "admin"], // revenue figures
  "saleslinks.manage": ["owner", "admin"],
  "sales.record": ["owner", "admin", "staff"],
  "inventory.adjust": ["owner", "admin", "staff"],
  "products.edit": ["owner", "admin"],
  "accounting.view": ["owner", "admin"],
  "coupons.manage": ["owner", "admin"],
} as const satisfies Record<string, readonly AdminRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: AdminRole, perm: Permission): boolean {
  return (PERMISSIONS[perm] as readonly AdminRole[]).includes(role);
}

export function permissionsFor(role: AdminRole): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(role, p));
}

export class AdminAuthError extends Error {
  constructor(
    message: string,
    readonly status: 401 | 403,
  ) {
    super(message);
  }
}

export async function requireAdmin(
  authorization: string | null | undefined,
  perm?: Permission,
): Promise<AdminUser> {
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new AdminAuthError("Please sign in.", 401);

  const db = getSupabaseAdmin();
  const { data: userData, error } = await db.auth.getUser(token);
  if (error || !userData.user)
    throw new AdminAuthError("Your session has expired. Please sign in again.", 401);

  const { data: row } = await db
    .from("admin_users")
    .select("role")
    .eq("user_id", userData.user.id)
    .maybeSingle();
  if (!row) throw new AdminAuthError("This account does not have admin access.", 403);

  const admin: AdminUser = {
    id: userData.user.id,
    email: userData.user.email ?? "",
    role: row.role as AdminRole,
  };
  if (perm && !can(admin.role, perm))
    throw new AdminAuthError("You don't have permission to do that.", 403);
  return admin;
}

export function assertPermission(admin: AdminUser, permission: Permission) {
  if (!can(admin.role, permission))
    throw new AdminAuthError("You don't have permission to do that.", 403);
}
