export function parseNairaToKobo(input: string): number | null {
  const match = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(
    input.trim().replace(/^₦\s*/, ""),
  );
  if (!match) return null;
  const kobo = Number(match[1].replaceAll(",", "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(kobo) ? kobo : null;
}

export function koboToInput(kobo: number): string {
  const whole = Math.trunc(kobo / 100);
  const remainder = kobo % 100;
  return remainder
    ? `${whole}.${String(remainder).padStart(2, "0").replace(/0$/, "")}`
    : String(whole);
}
