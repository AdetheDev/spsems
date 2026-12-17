"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import type { AlertLevel } from "@/lib/types";
import ui from "./console.module.css";
import f from "./forms.module.css";
import styles from "./Monitoring.module.css";
import { useAction } from "./useAction";

const LEVELS: { value: AlertLevel; label: string; hint: string }[] = [
  { value: "production", label: "Production only", hint: "Failed deploys and sites going down in production." },
  { value: "all", label: "Staging and production", hint: "Everything, including staging." },
  { value: "none", label: "No alert emails", hint: "Alerts still show in Labs." },
];

/** Which alerts you get by email, for projects you're on (owners and admins: every project). */
export function AlertSetting({ level }: { level: AlertLevel }) {
  const [value, setValue] = useState(level);
  const { run, busy, error } = useAction();
  return (
    <section className={`${ui.card} ${styles.card}`} aria-labelledby="alerts-setting-heading">
      <h2 id="alerts-setting-heading" className={ui.cardTitle}>
        Alert emails
      </h2>
      <fieldset className={styles.levels} disabled={busy}>
        <legend className={f.srOnly}>Which alerts to email you</legend>
        {LEVELS.map((l) => (
          <label key={l.value} className={styles.level}>
            <input
              type="radio"
              name="alerts"
              value={l.value}
              checked={value === l.value}
              onChange={() => {
                setValue(l.value);
                void run(() => api("/me/alerts", { body: { alerts: l.value } }));
              }}
            />
            <span>
              <span className={styles.levelLabel}>{l.label}</span>
              <span className={ui.muted}>{l.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {error ? <span className={f.error}>{error}</span> : null}
    </section>
  );
}
