/** What an emailed password link left in the address bar, after the #. */
export type LinkFragment = { accessToken: string; email: string } | { expired: boolean };

/**
 * Supabase's default emails send people back to
 * /reset-password#access_token=…&type=recovery, or #error_code=otp_expired for a dead link.
 * (Our own email templates use ?token=… instead, which the page reads on the server.)
 */
export function parseLinkFragment(fragment: string): LinkFragment {
  const params = new URLSearchParams(fragment);
  const accessToken = params.get("access_token");
  if (accessToken) return { accessToken, email: emailFrom(accessToken) };
  return { expired: params.has("error") || params.has("error_code") };
}

/** Only shown on the form, never trusted: the backend checks the token itself. */
function emailFrom(token: string): string {
  try {
    const body = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { email } = JSON.parse(atob(body)) as { email?: unknown };
    return typeof email === "string" ? email : "";
  } catch {
    return "";
  }
}

// Remembered here because the address bar is cleared as soon as it's been read.
let captured: string | null = null;

export function readFragment(): string {
  if (captured === null) captured = window.location.hash.slice(1);
  return captured;
}

/** Opening a second link in the same tab only changes the fragment, without a page load. */
export function onFragmentChange(notify: () => void): () => void {
  const update = () => {
    captured = window.location.hash.slice(1);
    notify();
  };
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}
