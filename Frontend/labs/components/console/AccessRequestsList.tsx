"use client";

import { useState } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import type { AccessRequest } from "@/lib/types";
import ui from "./console.module.css";
import styles from "./AccessRequestsList.module.css";

type Decision = {
  id: string;
  name: string;
  initials: string;
  email: string;
  outcome: "Approved" | "Declined";
  detail: string;
};
type Tab = "waiting" | "decided";

type Props = { requests: AccessRequest[]; recentlyDecided: Decision[] };

export function AccessRequestsList({ requests, recentlyDecided }: Props) {
  const [tab, setTab] = useState<Tab>("waiting");
  const [decided, setDecided] = useState<Decision[]>(recentlyDecided);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const waiting = requests.filter((r) => !decided.some((d) => d.id === r.id));

  async function decide(request: AccessRequest, outcome: Decision["outcome"]) {
    setBusy(request.id);
    setError(null);
    try {
      await api(`/access-requests/${request.id}/decision`, { body: { outcome: outcome.toLowerCase() } });
      setDecided((list) => [
        { id: request.id, name: request.name, initials: request.initials, email: request.email, outcome, detail: "Decided just now." },
        ...list,
      ]);
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't save that decision.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {error ? (
        <p className={ui.warning} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.tabs} role="tablist" aria-label="Requests">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "waiting"}
          className={`${styles.tab} ${tab === "waiting" ? styles.tabActive : ""}`}
          onClick={() => setTab("waiting")}
        >
          Waiting {waiting.length}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "decided"}
          className={`${styles.tab} ${tab === "decided" ? styles.tabActive : ""}`}
          onClick={() => setTab("decided")}
        >
          Decided
        </button>
      </div>

      {tab === "waiting" ? (
        waiting.length ? (
          waiting.map((r) => (
            // id lets other pages link straight to a request: /access-requests#seun
            <section key={r.id} id={r.id} className={`${ui.card} ${styles.request}`} aria-label={r.name}>
              <div className={styles.who}>
                <span className={styles.avatar} aria-hidden="true">
                  {r.initials}
                </span>
                <div className={styles.stack}>
                  <span className={styles.name}>{r.name}</span>
                  <span className={styles.email}>{r.email}</span>
                  <span className={styles.summary}>{r.summary}</span>
                </div>
              </div>
              <div className={styles.decide}>
                <button type="button" className={`${ui.primaryButton} ${styles.button}`} onClick={() => decide(r, "Approved")} disabled={busy === r.id}>
                  Approve
                </button>
                <button type="button" className={`${ui.secondaryButton} ${styles.button}`} onClick={() => decide(r, "Declined")} disabled={busy === r.id}>
                  Decline
                </button>
              </div>
            </section>
          ))
        ) : (
          <section className={`${ui.card} ${styles.note}`}>
            <h2 className={ui.cardTitle}>Nothing waiting</h2>
            <p className={styles.muted}>New requests show up here.</p>
          </section>
        )
      ) : null}

      {/* Figma shows this list under the waiting requests too: one tile per person. */}
      <h2 id="decided-heading" className={`${ui.cardTitle} ${styles.sectionTitle}`}>
        Decided recently
      </h2>
      {decided.length ? (
        <ul className={styles.decidedList} aria-labelledby="decided-heading">
          {decided.map((d) => (
            <li key={d.id} className={`${ui.card} ${styles.request}`}>
              <div className={styles.who}>
                <span className={styles.avatar} aria-hidden="true">
                  {d.initials}
                </span>
                <div className={styles.stack}>
                  <span className={styles.name}>{d.name}</span>
                  {d.email && d.email !== d.name ? <span className={styles.email}>{d.email}</span> : null}
                  <span className={styles.email}>{d.detail}</span>
                </div>
              </div>
              <span className={`${styles.outcome} ${d.outcome === "Approved" ? styles.approved : styles.declined}`}>{d.outcome}</span>
            </li>
          ))}
        </ul>
      ) : (
        <section className={`${ui.card} ${styles.note}`}>
          <p className={styles.muted}>Nothing decided in the last 30 days.</p>
        </section>
      )}
    </>
  );
}
