export function decimal(kobo: number) {
  const digits = String(Math.abs(kobo)).padStart(3, "0");
  return (kobo < 0 ? "-" : "") + digits.slice(0, -2) + "." + digits.slice(-2);
}
export function csv(rows: (string | number | null | undefined)[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? "")
              .replace(/^([\s]*[=+@-])/, "'$1")
              .replaceAll('"', '""');
            return '"' + text + '"';
          })
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}
export async function allRows<T>(fetchPage: (start: number, end: number) => Promise<T[]>) {
  const rows: T[] = [];
  for (;;) {
    const chunk = await fetchPage(rows.length, rows.length + 999);
    rows.push(...chunk);
    if (chunk.length < 1000) return rows;
  }
}
