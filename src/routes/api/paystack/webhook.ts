import { createFileRoute } from "@tanstack/react-router";
import { siteOrigin } from "@/lib/site-url";

/**
 * Paystack webhook: POST /api/paystack/webhook
 * - Signature is checked against the RAW body (HMAC-SHA512, secret key).
 * - Each event is stored once (unique event_key) so retries/duplicates are no-ops.
 * - We never trust the payload's status: we re-verify with Paystack's API before settling.
 */
export const Route = createFileRoute("/api/paystack/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { isValidWebhookSignature } = await import("@/server/paystack");
        const { verifyAndSettle } = await import("@/server/orders");
        const { getSupabaseAdmin } = await import("@/server/supabase-admin");

        const raw = await request.text();
        if (!isValidWebhookSignature(raw, request.headers.get("x-paystack-signature"))) {
          return new Response("invalid signature", { status: 401 });
        }

        let event: { event?: string; data?: { id?: number; reference?: string } };
        try {
          event = JSON.parse(raw);
        } catch {
          return new Response("bad json", { status: 400 });
        }

        const type = event.event ?? "unknown";
        const reference = event.data?.reference ?? null;
        const db = getSupabaseAdmin();

        const { data: inserted, error } = await db
          .from("payment_events")
          .upsert(
            {
              event_key: `${type}:${event.data?.id ?? reference ?? crypto.randomUUID()}`,
              event_type: type,
              reference,
              payload: event,
            },
            { onConflict: "event_key", ignoreDuplicates: true },
          )
          .select("id");
        if (error) {
          console.error("[webhook] store failed", error);
          return new Response("retry", { status: 500 }); // Paystack will retry
        }
        if (!inserted?.length) return new Response("duplicate", { status: 200 });

        const eventId = inserted[0].id;
        try {
          if (type === "charge.success" && reference) {
            await verifyAndSettle(reference, siteOrigin(request.url));
          }
          await db
            .from("payment_events")
            .update({ processed_at: new Date().toISOString() })
            .eq("id", eventId);
        } catch (e) {
          console.error("[webhook] processing failed", e);
          // Remove the marker so Paystack's retry gets processed instead of skipped.
          await db.from("payment_events").delete().eq("id", eventId);
          return new Response("retry", { status: 500 });
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});
