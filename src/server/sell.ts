import { createHash } from "node:crypto";
import {
  deleteCookie,
  getCookie,
  setCookie,
  setResponseHeader,
} from "@tanstack/react-start/server";
import type { z } from "zod";
import type { linkSaleInput } from "@/lib/admin/operations-input";
import { AdminActionError } from "./admin-errors";
import { readSaleFormData, saleCustomer, saleReceipt, throwSaleError } from "./admin-sales";
import { getSupabaseAdmin } from "./supabase-admin";

const COOKIE = "jasda_sell";
const cookieOptions = {
  path: "/",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
};
const expired = { ok: false as const, expired: true as const };
type SessionRow = { link_id: string; link_name: string };

function noCache() {
  setResponseHeader("Cache-Control", "private, no-store");
  setResponseHeader("Referrer-Policy", "no-referrer");
}

async function sessionLink(session: string) {
  const { data, error } = await getSupabaseAdmin().rpc("sales_session_link", {
    p_session: session,
  });
  if (error?.message.startsWith("SESSION_INVALID")) return null;
  if (error) throw error;
  return (data as SessionRow[])[0] ?? null;
}

export async function unlockSell(token: string, pin: string) {
  noCache();
  const { data, error } = await getSupabaseAdmin().rpc("open_sales_session", {
    p_token: token,
    p_pin: pin,
  });
  if (error) throw new Error("Could not unlock the sales link. Try again.");
  const row = (
    data as {
      status: "ok" | "invalid" | "bad_pin" | "locked";
      session_token: string | null;
      link_name: string | null;
      until: string | null;
    }[]
  )[0];
  if (row.status === "ok" && row.session_token) {
    setCookie(COOKIE, row.session_token, { ...cookieOptions, maxAge: 12 * 60 * 60 });
  }
  return {
    status: row.status,
    linkName: row.status === "ok" ? row.link_name : null,
    until: row.status === "locked" ? row.until : null,
  };
}

async function lookupActiveToken(token: string) {
  const { data, error } = await getSupabaseAdmin()
    .from("sales_links")
    .select("id")
    .eq("token_hash", createHash("sha256").update(token).digest("hex"))
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error("Could not check the sales link.");
  return data?.id ?? null;
}

async function boundSession(token: string) {
  const session = getCookie(COOKIE);
  if (!session) return null;
  const linkId = await lookupActiveToken(token);
  if (!linkId) return null;
  const link = await sessionLink(session);
  if (!link || link.link_id !== linkId) return null;
  return { session, linkName: link.link_name };
}

export async function getSellSession(token: string) {
  noCache();
  const match = await boundSession(token);
  if (match) return { active: true as const, linkName: match.linkName };
  return { active: false as const, locked: false, invalid: !(await lookupActiveToken(token)) };
}

export async function getSellFormData(token: string) {
  noCache();
  if (!(await boundSession(token))) return expired;
  return { ok: true as const, data: await readSaleFormData() };
}

export async function searchSellCustomers(token: string, q: string) {
  noCache();
  const match = await boundSession(token);
  if (!match) return expired;
  const { data, error } = await getSupabaseAdmin().rpc("search_customers_for_link", {
    p_session: match.session,
    p_q: q,
  });
  if (error?.message.startsWith("SESSION_INVALID")) return expired;
  if (error) throw new Error("Could not search customers. Try again.");
  return {
    ok: true as const,
    data: (data as { customer_id: string; name: string; phone_masked: string | null }[]).map(
      (row) => ({
        id: row.customer_id,
        name: row.name,
        phone: row.phone_masked,
      }),
    ),
  };
}

export async function recordSellSale(token: string, input: z.infer<typeof linkSaleInput>) {
  noCache();
  const match = await boundSession(token);
  if (!match) return expired;
  const { data, error } = await getSupabaseAdmin().rpc("record_link_sale", {
    p_session: match.session,
    p_items: input.items.map((item) => ({ variant_id: item.variantId, quantity: item.quantity })),
    p_payment_method: input.paymentMethod,
    p_fulfilment: input.fulfilment,
    p_customer: saleCustomer(input),
    p_delivery_zone_id: input.deliveryZoneId ?? null,
    p_note: input.note || null,
  });
  if (error?.message.startsWith("SESSION_INVALID")) return expired;
  if (error) {
    try {
      throwSaleError(error);
    } catch (cause) {
      if (cause instanceof AdminActionError) return { ok: false as const, message: cause.message };
      throw new Error(
        "Could not confirm the sale. Ask the owner to check Orders before trying again.",
      );
    }
  }
  return { ok: true as const, data: saleReceipt(data) };
}

export async function lockSell(token: string) {
  noCache();
  const match = await boundSession(token);
  if (match) {
    deleteCookie(COOKIE, cookieOptions);
    const { error } = await getSupabaseAdmin().rpc("close_sales_session", {
      p_session: match.session,
    });
    if (error) throw new Error("Could not end the server session.");
  }
  return null;
}
