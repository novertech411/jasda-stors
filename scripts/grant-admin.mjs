// Give a Supabase Auth user admin access (or create the user first).
//
//   npm run admin:grant -- you@example.com owner
//   npm run admin:grant -- staff@example.com staff
//   npm run admin:grant -- someone@example.com revoke
//
// If the email has no account yet, one is created with a random temporary
// password that is printed ONCE in your terminal — sign in and change it.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [email, role = "staff"] = process.argv.slice(2);
const ROLES = ["owner", "admin", "staff", "revoke"];
if (!email || !ROLES.includes(role)) {
  console.error("Usage: npm run admin:grant -- <email> <owner|admin|staff|revoke>");
  process.exit(1);
}

const url = process.env.VITE_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret)
  throw new Error("VITE_SUPABASE_URL and SUPABASE_SECRET_KEY must be set (.env.local)");
const db = createClient(url, secret, { auth: { persistSession: false } });

async function findUser(e) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === e.toLowerCase());
    if (hit || data.users.length < 200) return hit ?? null;
  }
  return null;
}

let user = await findUser(email);

if (role === "revoke") {
  if (!user) {
    console.log("No such user.");
    process.exit(0);
  }
  const { error } = await db.from("admin_users").delete().eq("user_id", user.id);
  if (error) throw error;
  console.log(`Removed admin access for ${email}.`);
  process.exit(0);
}

if (!user) {
  const password = randomBytes(12).toString("base64url");
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  user = data.user;
  console.log(`Created account ${email}`);
  console.log(`Temporary password (shown once): ${password}`);
}

const { error } = await db
  .from("admin_users")
  .upsert({ user_id: user.id, role }, { onConflict: "user_id" });
if (error) throw error;
console.log(`${email} is now: ${role}. Sign in at /admin/login`);
