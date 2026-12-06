"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/badges";
import { Panel } from "@/components/ui/Panel";
import { PhoneNav } from "@/components/ui/Phone";
import { AT_RISK, RISK_MODEL } from "@/lib/admin";
import styles from "./AtRisk.module.css";

type Filter = "all" | "high" | "medium";

/**
 * L4 Admin / At-risk students: who is flagged, why (in plain signals) and the
 * next step, with the model card beside it. AP11 on phones (cards, no filters).
 */
export function AtRisk() {
  const [filter, setFilter] = useState<Filter>("all");
  const high = AT_RISK.filter((r) => r.level === "high").length;
  const shown = AT_RISK.filter((r) => filter === "all" || r.level === filter);

  return (
    <>
      <PhoneNav href="/admin" title="At-risk students" label="Back to home" />

      <header className={styles.head}>
        <div className={styles.heading}>
          <h1 className={styles.title}>At-risk students</h1>
          <p className={styles.lede}>
            Predicted nightly from workflow signals. Use it to offer support early, never to grade or penalise.
            Students can see why they were flagged.
          </p>
        </div>
        <span className={styles.wide}>
          <Button variant="secondary" size="lg">
            Download model card
          </Button>
        </span>
      </header>

      <div className={styles.filters} role="radiogroup" aria-label="Show">
        {(
          [
            ["all", `All ${AT_RISK.length}`],
            ["high", `High ${high}`],
            ["medium", `Medium ${AT_RISK.length - high}`],
          ] as [Filter, string][]
        ).map(([f, label]) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={filter === f}
            className={styles.filter}
            onClick={() => setFilter(f)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={styles.columns}>
        <Panel title="Flagged this week" description="Sorted by risk, then by how long the situation has lasted" className={styles.flagged}>
          <ul>
            {shown.map((r) => (
              <li key={r.name} className={styles.row}>
                <span className={styles.avatarWide}>
                  <Avatar initials={r.initials} tone={r.tone} />
                </span>
                <span className={styles.avatarPhone}>
                  <Avatar initials={r.initials} tone={r.phoneTone} />
                </span>
                <div className={styles.copy}>
                  <div className={styles.top}>
                    <span className={styles.who}>
                      <span className={styles.name}>{r.name}</span>
                      <span className={styles.caption}>{r.topic}</span>
                    </span>
                    <span className={`${styles.tag} ${r.level === "high" ? styles.high : styles.medium}`}>
                      <span className={styles.dot} />
                      {r.level === "high" ? "High risk" : "Medium risk"}
                    </span>
                  </div>
                  <ul className={styles.reasons}>
                    {r.reasons.map((why) => (
                      <li key={why.text} className={styles.reason}>
                        {why.text}
                        {why.supervisorSide && <span className={styles.side}>Supervisor-side</span>}
                      </li>
                    ))}
                  </ul>
                  <ul className={styles.bullets}>
                    {r.reasons.slice(0, r.phoneReasons).map((why) => (
                      <li key={why.text}>• {why.phone ?? why.text}</li>
                    ))}
                  </ul>
                  <div className={styles.actions}>
                    <Button variant="secondary" size="lg" className={styles.action}>
                      {r.action}
                    </Button>
                    {r.message && (
                      <Button variant="quiet" size="lg" className={styles.action}>
                        {r.message}
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="How the prediction works" description="Plain-language model card" className={styles.model}>
          <div className={styles.modelBody}>
            <h3 className={styles.label}>Signals used</h3>
            <ul className={styles.modelList}>
              {RISK_MODEL.signals.map((s) => (
                <li key={s}>• {s}</li>
              ))}
            </ul>
            <h3 className={styles.label}>Never used</h3>
            <p className={styles.small}>{RISK_MODEL.never}</p>
            <div className={styles.quality}>
              <p className={styles.label}>{RISK_MODEL.quality.title}</p>
              <p className={styles.caption}>{RISK_MODEL.quality.text}</p>
            </div>
            <p className={styles.note}>{RISK_MODEL.note}</p>
          </div>
        </Panel>
      </div>
    </>
  );
}
