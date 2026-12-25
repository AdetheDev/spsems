/**
 * Canonical URL for Legend Labs — the single entry point for every product console.
 * Override with NEXT_PUBLIC_LABS_URL for custom domains or staging environments.
 */
export const LABS_URL = (
  process.env.NEXT_PUBLIC_LABS_URL ??
  (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://legend-labs.vercel.app")
).replace(/\/$/, "");

export function labsHref(path = "/overview"): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${LABS_URL}${clean}`;
}
