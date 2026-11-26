"use client";

import { useState } from "react";
import type { AccessRequest } from "@/lib/sample-data";
import ui from "./console.module.css";
import styles from "./AccessRequestsList.module.css";

type Decision = { request: AccessRequest; outcome: "Approved" | "Declined" };
type Tab = "waiting" | "decided";

export function AccessRequestsList({ requests }: { requests: AccessRequest[] }) {
  const [tab, setTab] = useState<Tab>("waiting");
  const [decided, setDecided] = useState<Decision[]>([]);
  const waiting = requests.filter((r) => !decided.some((d) => d.request.id === r.id));

  function decide(request: AccessRequest, outcome: Decision["outcome"]) {
    // TODO: send the decision to the backend once the endpoint exists.
    setDecided((list) => [{ request, outcome }, ...list]);
  }

  return (
    <>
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
                <button type="button" className={`${ui.primaryButton} ${styles.button}`} onClick={() => decide(r, "Approved")}>
                  Approve
                </button>
                <button type="button" className={`${ui.secondaryButton} ${styles.button}`} onClick={() => decide(r, "Declined")}>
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

      {/* Figma shows this card under the waiting list too. */}
      <section className={`${ui.card} ${styles.note}`} aria-labelledby="decided-heading">
        <h2 id="decided-heading" className={ui.cardTitle}>
          Decided recently
        </h2>
        {decided.length ? (
          <ul className={styles.decidedList}>
            {decided.map((d) => (
              <li key={d.request.id}>
                <span className={d.outcome === "Approved" ? ui.success : ui.warning}>{d.outcome}</span>{" "}
                {d.request.name} (sample data, not saved)
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>Nothing decided in the last 30 days.</p>
        )}
      </section>
    </>
  );
}
