import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import logoDataUrl from "@/assets/jasda-logo.png?inline";
import { customerName } from "@/lib/admin/order-display";
import { receiptDate, receiptPaymentLabel } from "@/lib/receipt-display";
import type { ReceiptData } from "./orders";

const INK = rgb(0x14 / 255, 0x14 / 255, 0x13 / 255);
const SUBTLE = rgb(0x6e / 255, 0x6a / 255, 0x63 / 255);
const HAIRLINE = rgb(0xe5 / 255, 0xe0 / 255, 0xd5 / 255);
const GOLD = rgb(0xeb / 255, 0xb9 / 255, 0x22 / 255);
const CREAM = rgb(0xfa / 255, 0xf8 / 255, 0xf3 / 255);

function ngn(kobo: number) {
  return "NGN " + (kobo / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });
}

function safe(value: string) {
  return value.replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

function wrap(value: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of safe(value).split(/\s+/)) {
    const candidate = line ? line + " " + word : word;
    if (font.widthOfTextAtSize(candidate, size) <= width) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const char of word) {
      if (font.widthOfTextAtSize(line + char, size) > width) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function buildReceiptPdf(r: ReceiptData, verifyUrl: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const date = r.paid_at!;
  pdf.setTitle(`JASDA Stores receipt ${r.order_number}`);
  pdf.setAuthor("JASDA Stores");
  pdf.setCreationDate(new Date(date));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const logo = await pdf.embedPng(Buffer.from(logoDataUrl.split(",")[1], "base64"));

  const width = 420,
    margin = 28,
    rightEdge = width - margin;
  const customer = [customerName(r.first_name, r.last_name), r.phone].filter(Boolean).join(" · ");
  const address = r.address
    ? [r.address, r.city].filter(Boolean).join(", ") +
      (r.delivery_zone_name ? ` (${r.delivery_zone_name})` : "")
    : null;
  const metadata = [
    { label: "Receipt no.", text: r.order_number as string },
    { label: "Paid via", text: receiptPaymentLabel(r.source, r.payment_method, r.channel) },
    { label: "Sold to", text: customer },
    ...(address ? [{ label: "Deliver to", text: address }] : []),
  ].map((row) => ({ ...row, lines: wrap(row.text, font, 9, 280) }));
  const itemRows = r.items.map((item) => ({
    ...item,
    lines: wrap(`${item.product_name} (${item.variant_name})`, font, 9, 148),
  }));
  const metadataHeight = metadata.reduce(
    (height, row) => height + Math.max(row.lines.length, 1) * 13,
    0,
  );
  const itemHeight = itemRows.reduce(
    (height, row) => height + Math.max(row.lines.length, 1) * 12 + 8,
    0,
  );
  const height = Math.max(520, 330 + metadataHeight + itemHeight);
  const page = pdf.addPage([width, height]);
  const text = (value: string, x: number, y: number, size = 9, f = font, color = INK) =>
    page.drawText(safe(value), { x, y, size, font: f, color });
  const right = (value: string, x: number, y: number, size = 9, f = font, color = INK) =>
    text(value, x - f.widthOfTextAtSize(safe(value), size), y, size, f, color);
  const rule = (y: number) =>
    page.drawLine({
      start: { x: margin, y },
      end: { x: rightEdge, y },
      thickness: 0.75,
      color: HAIRLINE,
    });

  page.drawRectangle({ x: 0, y: 0, width, height, color: CREAM });
  page.drawRectangle({ x: 0, y: height - 84, width, height: 84, color: INK });
  page.drawImage(logo, { x: margin, y: height - 65, width: 112, height: 46 });
  right("RECEIPT", rightEdge, height - 51, 20, bold, GOLD);

  let y = height - 113;
  page.drawRectangle({ x: margin, y: y - 5, width: 48, height: 19, color: GOLD });
  text("PAID", margin + 12, y, 10, bold);
  right(`${receiptDate(date)} (WAT)`, rightEdge, y, 9, font, SUBTLE);
  y -= 29;
  for (const row of metadata) {
    text(row.label, margin, y, 9, font, SUBTLE);
    row.lines.forEach((line, index) => text(line, margin + 76, y - index * 13));
    y -= Math.max(row.lines.length, 1) * 13;
  }

  y -= 5;
  rule(y);
  y -= 16;
  text("ITEM", margin, y, 8, bold, SUBTLE);
  right("QTY", 211, y, 8, bold, SUBTLE);
  right("PRICE", 294, y, 8, bold, SUBTLE);
  right("AMOUNT", rightEdge, y, 8, bold, SUBTLE);
  y -= 17;
  for (const row of itemRows) {
    row.lines.forEach((line, index) => text(line, margin, y - index * 12));
    right(String(row.quantity), 211, y);
    right(ngn(row.unit_price_kobo), 294, y);
    right(ngn(row.line_total_kobo), rightEdge, y, 9, bold);
    y -= Math.max(row.lines.length, 1) * 12 + 8;
  }
  rule(y + 5);
  y -= 14;

  const totals: [string, number][] = [
    ["Subtotal", r.subtotal_kobo],
    [r.delivery_zone_name ? `Delivery (${r.delivery_zone_name})` : "Delivery", r.delivery_fee_kobo],
  ];
  if (r.discount_kobo > 0) totals.push(["Discount", -r.discount_kobo]);
  for (const [label, value] of totals) {
    text(label, margin, y, 9, font, SUBTLE);
    right(value < 0 ? "- " + ngn(-value) : ngn(value), rightEdge, y);
    y -= 14;
  }
  rule(y + 4);
  y -= 13;
  text("TOTAL", margin, y, 11, bold);
  right(ngn(r.total_kobo), rightEdge, y, 13, bold);
  y -= 23;
  rule(y);
  y -= 18;

  text("Thank you for choosing JASDA.", margin, y, 15, serif);
  text("JASDA Stores · Jos, Plateau State", margin, y - 15, 9, font, SUBTLE);
  text("WhatsApp +234 817 091 7228", margin, y - 28, 9, font, SUBTLE);
  const url = new URL(verifyUrl);
  text(url.host, margin, y - 41, 9, font, SUBTLE);
  const verificationLabel = "Verify this receipt";
  text(verificationLabel, margin, y - 54, 9, bold);
  const annotation = pdf.context.register(
    pdf.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [margin, y - 56, margin + bold.widthOfTextAtSize(verificationLabel, 9), y - 44],
      Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: PDFString.of(url.href) },
    }),
  );
  page.node.set(PDFName.of("Annots"), pdf.context.obj([annotation]));
  return pdf.save();
}
