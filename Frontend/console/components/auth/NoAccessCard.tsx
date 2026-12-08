"use client";

import Link from "next/link";
import { useState, type MouseEvent } from "react";
import { api } from "@/lib/api/client";
import styles from "./NoAccessCard.module.css";

export function NoAccessCard({ email }: { email: string }) {
  const [requested, setRequested] = useState(false);

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    // Full page load on purpose: drops anything cached for the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/sign-in");
  }

  return (
    <section className={styles.card} aria-labelledby="no-access-title">
      <span className={styles.icon} aria-hidden="true">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="11" width="14" height="10" rx="1.5" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2" />
        </svg>
      </span>

      <h1 id="no-access-title" className={styles.title}>
        You don&apos;t have console access
      </h1>
      <p className={styles.body}>
        You&apos;re signed in as <strong>{email}</strong>. The console is only for the SPSEMS team.
        If you look after your university&apos;s setup, use your university&apos;s SPSEMS sign-in
        instead.
      </p>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primary}
          // TODO: send the request to the API so it shows up for the team lead.
          onClick={() => setRequested(true)}
          disabled={requested}
        >
          {requested ? "Request sent" : "Request access"}
        </button>
        <Link href="/sign-in" className={styles.secondary} onClick={signOut}>
          Sign out
        </Link>
      </div>

      <p className={styles.note} role="status">
        {requested
          ? "Your request is with the SPSEMS team lead. We'll email you when they decide."
          : "Requests go to the SPSEMS team lead, who approves or declines them."}
      </p>
    </section>
  );
}
