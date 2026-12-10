import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

import iconDataUrl from "@/assets/jasda-icon.png?inline";

import { manualPaymentLabels } from "@/lib/admin/operations-input";
import { customerName } from "@/lib/admin/order-display";
import type { ReceiptData } from "./orders";

// Brand tokens (match src/styles.css)
const INK = rgb(0x14 / 255, 0x14 / 255, 0x13 / 255);
const SUBTLE = rgb(0x6e / 255, 0x6a / 255, 0x63 / 255);
const HAIRLINE = rgb(0xe5 / 255, 0xe0 / 255, 0xd5 / 255);
const GOLD = rgb(0xeb / 255, 0xb9 / 255, 0x22 / 255);
const CREAM = rgb(0xfa / 255, 0xf8 / 255, 0xf3 / 255);

// Standard PDF fonts can't draw "₦", so amounts are written as "NGN 2,500".
function ngn(kobo: number) {
  return (
    "NGN " +
    (kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })
  );
}

function lagosTime(iso: string) {
  return new Date(iso).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** Strip characters the standard (WinAnsi) fonts can't encode, so odd input never crashes a receipt. */
function safe(text: string) {
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

export async function buildReceiptPdf(r: ReceiptData, verifyUrl: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`JASDA Stores receipt ${r.order_number}`);
  pdf.setAuthor("JASDA Stores");
  pdf.setCreationDate(new Date(r.paid_at!));

  const page = pdf.addPage([
    420,
    640 + (r.source === "manual" ? Math.max(0, r.items.length - 5) * 16 : 0),
  ]); // A5-ish portrait, phone friendly
  const { width, height } = page.getSize();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const M = 32; // margin

  const text = (
    p: PDFPage,
    s: string,
    x: number,
    y: number,
    size: number,
    f: PDFFont,
    color = INK,
  ) => p.drawText(safe(s), { x, y, size, font: f, color });
  const right = (s: string, y: number, size: number, f: PDFFont, color = INK) =>
    text(page, s, width - M - f.widthOfTextAtSize(safe(s), size), y, size, f, color);
  const rule = (y: number) =>
    page.drawLine({
      start: { x: M, y },
      end: { x: width - M, y },
      thickness: 0.75,
      color: HAIRLINE,
    });

  // Header band
  page.drawRectangle({ x: 0, y: height - 92, width, height: 92, color: INK });
  const icon = await pdf.embedPng(Buffer.from(iconDataUrl.split(",")[1], "base64"));
  page.drawImage(icon, { x: M, y: height - 70, width: 44, height: 44 });
  text(page, "JASDA STORES", M + 56, height - 44, 16, bold, rgb(1, 1, 1));
  text(page, "Pure Cold-Pressed Coconut Oil", M + 56, height - 60, 9, font, GOLD);
  right("RECEIPT", height - 44, 14, bold, GOLD);
  right(r.order_number, height - 60, 9, font, rgb(1, 1, 1));

  let y = height - 122;

  // PAID stamp + meta
  page.drawRectangle({ x: M, y: y - 6, width: 52, height: 20, color: GOLD });
  text(page, "PAID", M + 12, y, 10, bold);
  text(page, `Paid ${lagosTime(r.paid_at!)} (WAT)`, M + 64, y, 9, font, SUBTLE);
  y -= 30;

  const paidVia =
    r.source === "manual"
      ? (manualPaymentLabels[r.payment_method as keyof typeof manualPaymentLabels] ?? "Other")
      : r.channel
        ? `Paystack (${r.channel.replace(/_/g, " ")})`
        : "Paystack";
  const meta: [string, string][] = [
    ["Receipt no.", r.order_number],
    ["Payment ref.", r.payment_reference ?? ""],
    ["Paid via", paidVia],
  ];
  for (const [k, v] of meta) {
    text(page, k, M, y, 9, font, SUBTLE);
    text(page, v, M + 80, y, 9, bold);
    y -= 14;
  }
  y -= 8;

  // Customer / delivery
  rule(y);
  y -= 18;
  text(page, r.address ? "BILLED & DELIVERED TO" : "SOLD TO", M, y, 8, bold, SUBTLE);
  y -= 15;
  text(page, customerName(r.first_name, r.last_name), M, y, 10, bold);
  y -= 13;
  for (const line of [r.phone, r.email, r.address, [r.city, r.state].filter(Boolean).join(", ")]) {
    if (!line) continue;
    // wrap long addresses
    const words = safe(line).split(" ");
    let current = "";
    for (const w of words) {
      const next = current ? `${current} ${w}` : w;
      if (font.widthOfTextAtSize(next, 9) > width - 2 * M) {
        text(page, current, M, y, 9, font, SUBTLE);
        y -= 12;
        current = w;
      } else current = next;
    }
    if (current) {
      text(page, current, M, y, 9, font, SUBTLE);
      y -= 12;
    }
  }
  y -= 8;

  // Items
  rule(y);
  y -= 18;
  text(page, "ITEM", M, y, 8, bold, SUBTLE);
  text(page, "QTY", width - M - 150, y, 8, bold, SUBTLE);
  right("AMOUNT", y, 8, bold, SUBTLE);
  y -= 16;
  for (const it of r.items) {
    text(page, `${it.product_name} (${it.variant_name})`, M, y, 9.5, font);
    text(
      page,
      `${it.quantity} x ${ngn(it.unit_price_kobo)}`,
      width - M - 150,
      y,
      8.5,
      font,
      SUBTLE,
    );
    right(ngn(it.line_total_kobo), y, 9.5, font);
    y -= 16;
  }
  y -= 4;
  rule(y);
  y -= 18;

  // Totals
  const totals: [string, number][] = [
    ["Subtotal", r.subtotal_kobo],
    [r.delivery_zone_name ? `Delivery (${r.delivery_zone_name})` : "Delivery", r.delivery_fee_kobo],
  ];
  if (r.discount_kobo > 0) totals.push(["Discount", -r.discount_kobo]);
  for (const [k, v] of totals) {
    text(page, k, M, y, 9.5, font, SUBTLE);
    right(v < 0 ? `- ${ngn(-v)}` : ngn(v), y, 9.5, font);
    y -= 15;
  }
  y -= 14;
  page.drawRectangle({ x: M, y: y - 10, width: width - 2 * M, height: 28, color: CREAM });
  text(page, "TOTAL PAID", M + 10, y, 10, bold);
  right(ngn(r.total_kobo), y, 12, bold);

  // Footer
  const fy = 58;
  page.drawLine({
    start: { x: M, y: fy + 26 },
    end: { x: width - M, y: fy + 26 },
    thickness: 0.75,
    color: HAIRLINE,
  });
  text(page, "Thank you for shopping with JASDA Stores.", M, fy + 10, 9, bold);
  text(
    page,
    "Questions? WhatsApp 0817 091 7228 and quote your receipt number.",
    M,
    fy - 4,
    8,
    font,
    SUBTLE,
  );
  text(page, `Verify this receipt: ${verifyUrl}`, M, fy - 18, 7, font, SUBTLE);

  return pdf.save();
}
