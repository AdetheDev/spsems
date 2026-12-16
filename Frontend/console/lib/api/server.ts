import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

const APP = "console";
const backendUrl = process.env.BACKEND_URL ?? "http://localhost:4000";

/**
 * Reads from the backend during a server render, passing the visitor's session cookies along.
 * Sends people to sign-in, two-step or no-access when their session calls for it, and 404s for
 * missing records. With `optional`, a "your role can't see this" answer comes back as null.
 */
export async function serverApi<T>(path: string, opts: { optional?: boolean } = {}): Promise<T | null> {
  const cookieHeader = (await cookies()).toString();
  const res = await fetch(`${backendUrl}/${APP}${path}`, {
    headers: { cookie: cookieHeader },
    cache: "no-store",
  });
  if (res.ok) return (await res.json()) as T;

  const code: string | undefined = (await res.json().catch(() => null))?.error?.code;
  if (code === "signed_out" || code === "token_expired") redirect("/sign-in");
  if (code === "session_expired") redirect("/session-ended");
  if (code === "mfa_required") redirect("/verify");
  if (code === "no_access") redirect("/no-access");
  if (code === "forbidden" && opts.optional) return null;
  if (res.status === 404) notFound();
  throw new Error(`Backend ${path} answered ${res.status}`);
}

/** Like serverApi, for reads every member can make. */
export async function serverGet<T>(path: string): Promise<T> {
  return (await serverApi<T>(path)) as T;
}
