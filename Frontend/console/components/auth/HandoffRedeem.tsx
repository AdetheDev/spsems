"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, pageAfterAuth, type AuthNext } from "@/lib/api/client";
import styles from "./auth.module.css";

/**
 * Finishes opening the console from Legend Labs. The one-time code arrives in the URL fragment
 * (never sent to a server log); it's removed from the address bar before anything else.
 */
export function HandoffRedeem() {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // The code works once, so never send it twice (React runs effects twice in development).
    if (started.current) return;
    started.current = true;
    const code = new URLSearchParams(window.location.hash.slice(1)).get("code");
    window.history.replaceState(null, "", window.location.pathname);
    const redeem = code
      ? api<{ next: AuthNext }>("/auth/handoff/redeem", { body: { code } })
      : Promise.reject(new Error("This link is missing its code. Go back and open the console again."));
    redeem
      .then(({ next }) => window.location.replace(pageAfterAuth(next, "/overview")))
      .catch((err) => setError(err instanceof Error ? err.message : "Couldn't open the console. Try again."));
  }, []);

  return (
    <div className={styles.form} role="status">
      <div className={styles.heading}>
        <h1>{error ? "Couldn't open the console" : "Opening the console…"}</h1>
        <p>{error ?? "Signing you in with your Legend Labs session."}</p>
      </div>
      {error ? (
        <Link href="/sign-in" className={styles.submit}>
          Sign in instead
        </Link>
      ) : null}
    </div>
  );
}
