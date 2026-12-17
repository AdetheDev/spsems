"use client";

import Link from "next/link";
import { useState, type MouseEvent } from "react";
import { ApiError, api } from "@/lib/api/client";
import { useAccessRequest } from "@/lib/useAccessRequest";
import styles from "./NoAccessCard.module.css";

export function NoAccessCard({ email }: { email: string }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { state, reload } = useAccessRequest();
  const approved = state?.status === "approved" || state?.isMember;
  const requested = state?.status === "waiting" && !approved;

  async function requestAccess() {
    setSending(true);
    setError(null);
    try {
      await api("/access-requests", { method: "POST" });
      reload();
    } catch (err) {
      // Asking twice is fine: the first request is still with the team lead.
      if (err instanceof ApiError && err.code === "already_requested") reload();
      else setError(err instanceof Error ? err.message : "Couldn't send your request. Try again.");
    } finally {
      setSending(false);
    }
  }

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    // Full page load on purpose: drops anything cached for the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/sign-in");
  }

  if (approved) {
    return (
      <section className={styles.card} aria-labelledby="no-access-title">
        <h1 id="no-access-title" className={styles.title}>
          You&apos;ve been approved
        </h1>
        <p className={styles.body} role="status">
          Your request for console access was approved. Sign in again to start using the console. We&apos;ve sent
          you an email too.
        </p>
        <div className={styles.actions}>
          <Link href="/sign-in" className={styles.primary} onClick={signOut}>
            Sign in now
          </Link>
        </div>
      </section>
    );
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
          onClick={requestAccess}
          disabled={requested || sending}
        >
          {requested ? "Request sent" : sending ? "Sending…" : "Request access"}
        </button>
        <Link href="/sign-in" className={styles.secondary} onClick={signOut}>
          Sign out
        </Link>
      </div>

      <p className={styles.note} role="status">
        {error
          ? error
          : requested
            ? "Your request is with the SPSEMS team lead, who has been emailed. This page changes as soon as they decide, and you'll get an email too."
            : state?.status === "declined"
              ? "Your last request was declined. You can ask again."
              : "Requests go to the SPSEMS team lead, who approves or declines them."}
      </p>
    </section>
  );
}
