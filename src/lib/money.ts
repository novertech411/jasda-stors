/** All money in the app is integer kobo (₦1 = 100 kobo). Format only at the edge. */
const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatNaira(kobo: number): string {
  // Intl renders "NGN" as "₦" in en-NG; normalise in case a runtime falls back.
  return naira.format(kobo / 100).replace(/^NGN\s?/, "₦");
}
