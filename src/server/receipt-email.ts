import { emailConfigured, sendEmail } from "./email";
import { getReceiptData } from "./orders";
import { buildReceiptPdf } from "./receipt";
import { getSupabaseAdmin } from "./supabase-admin";

const naira = (kobo: number) =>
  "₦" + (kobo / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/**
 * Email the PDF receipt for a paid order — at most once per order.
 * Never throws: a failed email must not affect payment confirmation.
 */
export async function sendReceiptEmailOnce(
  reference: string,
  siteUrl: string,
  opts: { force?: boolean } = {},
) {
  if (!emailConfigured()) return { status: "skipped" as const };
  const db = getSupabaseAdmin();

  // Claim the send atomically so the redirect and the webhook can't both email.
  let claim = db
    .from("orders")
    .update({ receipt_emailed_at: new Date().toISOString(), receipt_email_error: null })
    .eq("payment_reference", reference)
    .eq("payment_status", "successful");
  if (!opts.force) claim = claim.is("receipt_emailed_at", null);
  const { data: claimed, error: claimErr } = await claim.select("id");
  if (claimErr) {
    console.error("[receipt-email] claim failed", claimErr);
    return { status: "error" as const };
  }
  if (!claimed?.length) return { status: "already_sent" as const };
  const orderId = claimed[0].id;

  try {
    const r = await getReceiptData(reference);
    if (!r) throw new Error("receipt data unavailable");
    const verifyUrl = `${siteUrl}/checkout/verify?reference=${encodeURIComponent(reference)}`;
    const pdf = await buildReceiptPdf(r, verifyUrl);

    const rows = r.items
      .map(
        (i) =>
          `<tr><td style="padding:8px 0;border-bottom:1px solid #e5e0d5">${esc(i.product_name)} (${esc(i.variant_name)}) × ${i.quantity}</td>` +
          `<td style="padding:8px 0;border-bottom:1px solid #e5e0d5;text-align:right">${naira(i.line_total_kobo)}</td></tr>`,
      )
      .join("");

    const html = `<!doctype html><html><body style="margin:0;background:#faf8f3;font-family:Helvetica,Arial,sans-serif;color:#141413">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e5e0d5">
<tr><td style="background:#141413;padding:20px 28px;color:#ffffff;font-size:18px;font-weight:bold;letter-spacing:2px">JASDA STORES
<div style="color:#ebb922;font-size:12px;font-weight:normal;letter-spacing:0;margin-top:4px">Pure Cold-Pressed Coconut Oil</div></td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 8px;font-size:20px;font-weight:bold">Thank you, ${esc(r.first_name)}!</p>
<p style="margin:0 0 20px;color:#6e6a63;font-size:14px;line-height:1.6">We've received your payment for order <strong style="color:#141413">${esc(r.order_number)}</strong>. Your receipt is attached as a PDF.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${rows}
<tr><td style="padding:8px 0;color:#6e6a63">Delivery (${esc(r.delivery_zone_name)})</td><td style="padding:8px 0;text-align:right">${naira(r.delivery_fee_kobo)}</td></tr>
<tr><td style="padding:12px 0;font-weight:bold;font-size:16px">Total paid</td><td style="padding:12px 0;text-align:right;font-weight:bold;font-size:16px">${naira(r.total_kobo)}</td></tr>
</table>
<p style="margin:20px 0 0;color:#6e6a63;font-size:13px;line-height:1.6">Delivering to: ${esc(r.address)}, ${esc(r.city)}, ${esc(r.state)}</p>
<p style="margin:24px 0 0"><a href="${verifyUrl}" style="display:inline-block;background:#141413;color:#ffffff;text-decoration:none;padding:12px 22px;font-size:12px;font-weight:bold;letter-spacing:2px">VIEW ORDER</a></p>
<p style="margin:24px 0 0;color:#6e6a63;font-size:12px;line-height:1.6">Questions? WhatsApp us on <a href="https://wa.me/2348170917228" style="color:#141413">0817 091 7228</a> and quote ${esc(r.order_number)}.</p>
</td></tr></table></td></tr></table></body></html>`;

    const text =
      `Thank you, ${r.first_name}!\n\nWe've received your payment for order ${r.order_number}. Your receipt is attached.\n\n` +
      r.items
        .map(
          (i) =>
            `${i.product_name} (${i.variant_name}) x ${i.quantity}: ${naira(i.line_total_kobo)}`,
        )
        .join("\n") +
      `\nDelivery (${r.delivery_zone_name}): ${naira(r.delivery_fee_kobo)}\nTotal paid: ${naira(r.total_kobo)}\n\n` +
      `View your order: ${verifyUrl}\nQuestions? WhatsApp 0817 091 7228.`;

    await sendEmail({
      to: r.email,
      subject: `Your JASDA Stores receipt — ${r.order_number}`,
      html,
      text,
      attachments: [{ filename: `JASDA-Receipt-${r.order_number}.pdf`, content: pdf }],
    });
    return { status: "sent" as const };
  } catch (e) {
    console.error("[receipt-email] send failed", e);
    // Release the claim so a retry (or admin "resend") can try again.
    await db
      .from("orders")
      .update({
        receipt_emailed_at: null,
        receipt_email_error: String(e instanceof Error ? e.message : e).slice(0, 500),
      })
      .eq("id", orderId);
    return { status: "error" as const };
  }
}
