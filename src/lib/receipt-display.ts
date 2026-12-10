import { manualPaymentLabels } from "./admin/operations-input";
import { whatsappNumber } from "./admin/order-display";

export function receiptPaymentLabel(source: string, method: string | null, channel: string | null) {
  return source === "manual"
    ? (manualPaymentLabels[method as keyof typeof manualPaymentLabels] ?? "Other")
    : channel
      ? `Paystack (${channel.replace(/_/g, " ")})`
      : "Paystack";
}

export function receiptWhatsapp(number: string, url: string, phone?: string | null) {
  const recipient = phone ? whatsappNumber(phone) : "";
  return `https://wa.me/${recipient}?text=${encodeURIComponent(`Your JASDA receipt ${number}: ${url}`)}`;
}

export function receiptDate(date: string) {
  return new Date(date).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  });
}
