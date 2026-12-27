import { NextResponse, type NextRequest } from "next/server";
import { backendUrl } from "./lib/backend-url";

const APP = "labs";
const ACCESS = [`${APP}_at`, `__Host-${APP}-at`];
const REFRESH = [`${APP}_rt`, `__Host-${APP}-rt`];

/**
 * Keeps the session fresh for page renders. The access cookie expires with its token; when it
 * has gone but the refresh cookie is still there, swap it for a new one before the page renders
 * (server components can't set cookies themselves).
 */
export async function proxy(request: NextRequest) {
  const has = (names: string[]) => names.some((n) => request.cookies.has(n));
  if (has(ACCESS) || !has(REFRESH)) return NextResponse.next();

  let res: Response;
  try {
    res = await fetch(`${backendUrl}/${APP}/auth/refresh`, {
      method: "POST",
      headers: { cookie: request.headers.get("cookie") ?? "", origin: request.nextUrl.origin },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Backend temporarily unreachable: let the page continue rather than 500ing every route.
    return NextResponse.next();
  }
  const setCookies = res.headers.getSetCookie();

  // Hand the new cookies to this render, and to the browser for the next request.
  for (const line of setCookies) {
    const [pair = ""] = line.split(";");
    const eq = pair.indexOf("=");
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!name) continue;
    if (value) request.cookies.set(name, value);
    else request.cookies.delete(name);
  }
  const response = NextResponse.next({ request: { headers: request.headers } });
  for (const line of setCookies) response.headers.append("set-cookie", line);
  return response;
}

export const config = {
  // Pages only: not the API proxy, build output, service worker, manifest, or public/ assets.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|icons|brand|landing|track\\.js).*)"],
};
