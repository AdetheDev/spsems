/**
 * Where the shared backend (../../Backend) lives, from BACKEND_URL. Server-side only: the browser
 * never sees it. Forgives a missing https://, stray spaces or quotes, and a trailing slash, any of
 * which would otherwise fail the build or break every request.
 */
export function parseBackendUrl(value: string | undefined): string {
  const url = (value ?? "").trim().replace(/^["']|["']$/g, "").trim().replace(/\/+$/, "");
  if (!url) return "http://localhost:4000";
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export const backendUrl = parseBackendUrl(process.env.BACKEND_URL);
