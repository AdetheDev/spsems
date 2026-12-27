"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, pageAfterAuth, type AuthNext } from "@/lib/api/client";
import styles from "./AuthForm.module.css";

/**
 * Finishes opening Legend Labs from the SPSEMS console. The one-time code arrives in the URL
 * fragment (never sent to a server log); it's removed from the address bar before anything else.
 */
export function HandoffRedeem() {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // The code works once, so never send it twice (React runs effects twice in development).
    if (started.current) return;
    started.current = true;
    const code = new URLSearchParams(window.location.hash.slice(1)).get("code");
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    const redeem = code
      ? api<{ next: AuthNext }>("/auth/handoff/redeem", { body: { code } })
      : Promise.reject(new Error("This link is missing its code. Go back and open Legend Labs again."));
    redeem
      .then(({ next }) => window.location.replace(pageAfterAuth(next, "/overview")))
      .catch((err) => setError(err instanceof Error ? err.message : "Couldn't open Legend Labs. Try again."));
  }, []);

  return (
    <div className={styles.form} role="status">
      <div className={styles.heading}>
        <h1 className={styles.title}>{error ? "Couldn't open Legend Labs" : "Opening Legend Labs…"}</h1>
        <p className={styles.subtitle}>{error ?? "Signing you in with your SPSEMS console session."}</p>
      </div>
      {error ? (
        <Link href="/sign-in" className={styles.submit}>
          Sign in instead
        </Link>
      ) : null}
    </div>
  );
}
