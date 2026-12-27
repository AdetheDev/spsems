// Calls the backend from the browser through this app's /api proxy (see next.config.ts).
// Session cookies are httpOnly, so page scripts never touch a token.

/** An error the backend chose to show: `code` is stable, `message` is written for people. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type Options = { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown };

async function send(path: string, { method, body }: Options): Promise<Response> {
  return fetch(`/api${path}`, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
    cache: "no-store",
  });
}

async function toError(res: Response): Promise<ApiError> {
  const data = await res.json().catch(() => null);
  return new ApiError(
    res.status,
    data?.error?.code ?? "unknown",
    data?.error?.message ?? "Something went wrong. Try again.",
  );
}

let inflightRefresh: Promise<boolean> | null = null;

/** Single-flight refresh so concurrent polling requests never race refresh-token rotation. */
function refreshSessionOnce(): Promise<boolean> {
  if (!inflightRefresh) {
    inflightRefresh = send("/auth/refresh", { method: "POST" })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        inflightRefresh = null;
      });
  }
  return inflightRefresh;
}

/**
 * Sends a request to the backend. When the access token has run out it refreshes the session
 * once (deduplicated across concurrent callers) and retries. Throws ApiError on any other failure.
 */
export async function api<T = unknown>(path: string, options: Options = {}): Promise<T> {
  let res = await send(path, options);
  if (res.status === 401) {
    const err = await toError(res.clone());
    if (err.code === "token_expired" && (await refreshSessionOnce())) {
      res = await send(path, options);
    }
  }
  if (!res.ok) throw await toError(res);
  return (res.status === 204 ? null : await res.json()) as T;
}

/** Where to send someone whose session can't do this. */
const AUTH_PAGES: Record<string, string> = {
  signed_out: "/sign-in",
  token_expired: "/sign-in",
  session_expired: "/session-ended",
  mfa_required: "/verify",
  no_access: "/no-access",
};

/**
 * If `err` means the session is gone or incomplete, moves to the right page and returns true.
 * Otherwise returns false so the caller can show the error.
 */
export function redirectForAuthError(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  const page = AUTH_PAGES[err.code];
  if (!page) return false;
  const here = `${window.location.pathname}${window.location.search}`;
  window.location.assign(err.code === "session_expired" ? `${page}?next=${encodeURIComponent(here)}` : page);
  return true;
}

/** Only same-site paths, so a ?next= link can't send people to another site. */
export function safeNext(next: string | null | undefined, fallback: string): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : fallback;
}

/** The backend's answer to an auth step: where to go next. */
export type AuthNext = "verify" | "enroll" | "done" | "no-access" | "sign-in";

/**
 * The page for an auth step's `next`. "done" goes back to the page in ?next= (same-site only)
 * or to `home`. Two-step setup ("enroll") has no screen yet.
 */
export function pageAfterAuth(next: AuthNext, home: string): string {
  switch (next) {
    case "verify":
      return "/verify";
    case "enroll":
      return "/two-step/setup";
    case "no-access":
      return "/no-access";
    case "sign-in":
      return "/sign-in";
    default:
      return safeNext(new URLSearchParams(window.location.search).get("next"), home);
  }
}
