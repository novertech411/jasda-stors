/**
 * Public origin of the site (e.g. "https://www.jasda.ng"), from the SITE_URL env var.
 * Server-side only (reads process.env). Tolerates common typos in the env value:
 * surrounding spaces/quotes, a missing "https://", a trailing slash or path.
 * Falls back to `fallback` (any URL; only its origin is used) if SITE_URL is unset or unusable.
 */
export function siteOrigin(fallback: string): string;
export function siteOrigin(fallback?: string): string | undefined;
export function siteOrigin(fallback?: string): string | undefined {
  const fromEnv = parseOrigin(process.env.SITE_URL);
  if (fromEnv) return fromEnv;
  if (process.env.SITE_URL)
    console.error("[site-url] SITE_URL is not a valid URL; using request origin");
  return fallback ? parseOrigin(fallback) : undefined;
}

function parseOrigin(value: string | undefined): string | undefined {
  let v = value
    ?.trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
  if (!v) return undefined;
  if (!/^https?:\/\//i.test(v)) v = "https://" + v.replace(/^\/+/, "");
  try {
    return new URL(v).origin;
  } catch {
    return undefined;
  }
}
