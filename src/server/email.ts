/**
 * SERVER ONLY — transactional email via Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 * If RESEND_API_KEY / EMAIL_FROM are not set, sending is skipped (not an error),
 * so the shop keeps working before email is configured.
 */
export interface EmailAttachment {
  filename: string;
  content: Uint8Array;
}

export type SendResult = { status: "sent"; id: string } | { status: "skipped"; reason: string };

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: EmailAttachment[];
}): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM; // e.g. "JASDA Stores <orders@yourdomain.com>"
  if (!apiKey || !from)
    return { status: "skipped", reason: "RESEND_API_KEY or EMAIL_FROM not set" };

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [input.to],
      reply_to: process.env.EMAIL_REPLY_TO || undefined,
      subject: input.subject,
      html: input.html,
      text: input.text,
      attachments: input.attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.content).toString("base64"),
      })),
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !body.id)
    throw new Error(`Resend failed (${res.status}): ${body.message ?? "unknown error"}`);
  return { status: "sent", id: body.id };
}
