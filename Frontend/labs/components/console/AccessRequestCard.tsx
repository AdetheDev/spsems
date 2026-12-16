"use client";

import Link from "next/link";
import { useState } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import type { AccessRequest } from "@/lib/types";
import styles from "./AccessRequestCard.module.css";

export function AccessRequestCard({ request }: { request: AccessRequest }) {
  const [decision, setDecision] = useState<"approved" | "declined" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(outcome: "approved" | "declined") {
    setBusy(true);
    setError(null);
    try {
      await api(`/access-requests/${request.id}/decision`, { body: { outcome } });
      setDecision(outcome);
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't save that decision.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.card} aria-labelledby="request-heading">
      <h2 id="request-heading" className={styles.title}>
        Access request
      </h2>
      <Link href={`/access-requests#${request.id}`} className={styles.request}>
        <span className={styles.name}>{request.name}</span>
        <span className={styles.summary}>{request.summary}</span>
      </Link>
      {decision ? (
        <p className={styles.result} role="status">
          {decision === "approved" ? "Approved" : "Declined"}.
        </p>
      ) : (
        <div className={styles.decide}>
          <button type="button" className={styles.approve} onClick={() => decide("approved")} disabled={busy}>
            Approve
          </button>
          <button type="button" className={styles.decline} onClick={() => decide("declined")} disabled={busy}>
            Decline
          </button>
        </div>
      )}
      {error ? (
        <p className={styles.result} role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
