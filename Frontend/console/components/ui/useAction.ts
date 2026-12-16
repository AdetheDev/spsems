"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { redirectForAuthError } from "@/lib/api/client";

/**
 * Runs an API call for a button or form: tracks busy state, shows the backend's message on
 * failure (or moves to sign-in when the session is gone), and re-renders the page's server data
 * on success.
 */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T>(call: () => Promise<T>, { refresh = true } = {}): Promise<T | undefined> {
    setBusy(true);
    setError(null);
    try {
      const result = await call();
      if (refresh) router.refresh();
      return result;
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "That didn't work. Try again.");
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  return { run, busy, error, setError };
}
