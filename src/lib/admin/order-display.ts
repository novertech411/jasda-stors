import { manualPaymentLabels } from "./operations-input";

export function manualOrderLabel(method: string | null) {
  return `Manual · ${manualPaymentLabels[method as keyof typeof manualPaymentLabels] ?? "Other"}`;
}

export function customerName(first: string | null, last: string | null) {
  if (first === "Walk-in" && !last) return "Walk-in customer";
  return [first, last].filter(Boolean).join(" ") || "Walk-in customer";
}

export function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return "234" + digits.slice(1);
  if (digits.length === 10 && !phone.trim().startsWith("+")) return "234" + digits;
  return digits;
}
