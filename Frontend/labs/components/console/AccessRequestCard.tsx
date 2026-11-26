"use client";

import Link from "next/link";
import { useState } from "react";
import type { AccessRequest } from "@/lib/sample-data";
import styles from "./AccessRequestCard.module.css";

export function AccessRequestCard({ request }: { request: AccessRequest }) {
  const [decision, setDecision] = useState<"approved" | "declined" | null>(null);

  // TODO: send the decision to the backend once the endpoint exists.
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
          {decision === "approved" ? "Approved" : "Declined"} (sample data, not saved).
        </p>
      ) : (
        <div className={styles.decide}>
          <button type="button" className={styles.approve} onClick={() => setDecision("approved")}>
            Approve
          </button>
          <button type="button" className={styles.decline} onClick={() => setDecision("declined")}>
            Decline
          </button>
        </div>
      )}
    </section>
  );
}
