"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import ui from "./console.module.css";
import f from "./forms.module.css";
import styles from "./Monitoring.module.css";
import { useAction } from "./useAction";

export type UptimeEnvironment = {
  id: string;
  name: string;
  url: string | null;
  siteUp: boolean | null;
  lastCheck: string | null;
  downFor: string | null;
  day: number | null;
  week: number | null;
  recent: { at: string; when: string; up: boolean; status: number | null; ms: number | null; error: string | null }[];
};

export type AlertRow = {
  id: number;
  kind: "deploy_failed" | "site_down" | "site_up";
  title: string;
  detail: string;
  when: string;
  projectId: string;
  projectName: string;
};

const pct = (n: number | null) => (n === null ? "–" : `${n}%`);

function AddressForm({ env }: { env: UptimeEnvironment }) {
  const { run, busy, error } = useAction();
  const [url, setUrl] = useState(env.url ?? "");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(() => api(`/environments/${env.id}/address`, { body: { url } }));
  }
  return (
    <form className={styles.address} onSubmit={submit}>
      <label className={f.srOnly} htmlFor={`addr-${env.id}`}>
        Address to check for {env.name}
      </label>
      <input
        id={`addr-${env.id}`}
        className={f.select}
        type="url"
        inputMode="url"
        placeholder="https://your-site.com"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <button type="submit" className={f.small} disabled={busy}>
        {busy ? "Saving…" : url ? "Save" : "Stop checking"}
      </button>
      {error ? <span className={f.error}>{error}</span> : null}
    </form>
  );
}

function CheckNow({ id }: { id: string }) {
  const { run, busy, error } = useAction();
  return (
    <>
      <button type="button" className={f.small} disabled={busy} onClick={() => void run(() => api(`/environments/${id}/check`, { method: "POST" }))}>
        {busy ? "Checking…" : "Check now"}
      </button>
      {error ? <span className={f.error}>{error}</span> : null}
    </>
  );
}

/** Uptime per environment: is the site answering, how often over the last day and week. */
export function UptimeCard({ environments, canManage }: { environments: UptimeEnvironment[]; canManage: boolean }) {
  return (
    <section className={`${ui.card} ${styles.card}`} aria-labelledby="uptime-heading">
      <h2 id="uptime-heading" className={ui.cardTitle}>
        Uptime
      </h2>
      <p className={styles.hint}>Checked every 5 minutes. Owners, admins and people on the project are emailed when a site goes down.</p>
      {environments.map((env) => (
        <div key={env.id} className={styles.env}>
          <div className={styles.envHead}>
            <span className={styles.envName}>{env.name}</span>
            <span
              className={`${styles.state} ${env.siteUp === false ? styles.down : env.siteUp ? styles.up : styles.unknown}`}
            >
              {env.url === null ? "Not checked" : env.siteUp === false ? "Down" : env.siteUp ? "Up" : "Waiting"}
            </span>
          </div>
          {env.url ? (
            <>
              <a href={env.url} className={styles.url} target="_blank" rel="noopener noreferrer">
                {env.url.replace(/^https:\/\//, "")}
              </a>
              {env.siteUp === false && env.downFor ? <p className={styles.downFor}>Down for {env.downFor}</p> : null}
              <dl className={styles.stats}>
                <div>
                  <dt>Last 24 hours</dt>
                  <dd>{pct(env.day)}</dd>
                </div>
                <div>
                  <dt>Last 7 days</dt>
                  <dd>{pct(env.week)}</dd>
                </div>
              </dl>
              {env.recent.length ? (
                <ol className={styles.strip} aria-label={`Last ${env.recent.length} checks, oldest first`}>
                  {env.recent.map((c) => (
                    <li
                      key={c.at}
                      className={c.up ? styles.tickUp : styles.tickDown}
                      title={`${c.when}: ${c.up ? `up${c.ms !== null ? `, ${c.ms} ms` : ""}` : c.error ?? "down"}`}
                    >
                      <span className={f.srOnly}>
                        {c.when}: {c.up ? "up" : `down, ${c.error ?? "no answer"}`}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : null}
              <div className={styles.row}>
                <span className={ui.muted}>{env.lastCheck ? `Checked ${env.lastCheck.toLowerCase()}` : "Not checked yet"}</span>
                <CheckNow id={env.id} />
              </div>
            </>
          ) : (
            <p className={ui.muted}>{canManage ? "Add the site's address to start checking it." : "An owner or admin can add the address to check."}</p>
          )}
          {canManage ? (
            <details className={styles.edit}>
              <summary>{env.url ? "Change address" : "Add address"}</summary>
              <AddressForm env={env} />
            </details>
          ) : null}
        </div>
      ))}
    </section>
  );
}

const KIND_LABEL = { deploy_failed: "Deploy failed", site_down: "Site down", site_up: "Back up" } as const;

/** Recent alerts, newest first. */
export function AlertList({ alerts, showProject = false }: { alerts: AlertRow[]; showProject?: boolean }) {
  return (
    <section className={`${ui.card} ${styles.card}`} aria-labelledby="alerts-heading">
      <h2 id="alerts-heading" className={ui.cardTitle}>
        Alerts
      </h2>
      {alerts.length === 0 ? (
        <p className={ui.muted}>No alerts. Failed deploys and sites going down show here and are emailed.</p>
      ) : (
        <ul className={styles.alerts}>
          {alerts.map((a) => (
            <li key={a.id} className={styles.alert}>
              <span className={`${styles.kind} ${a.kind === "site_up" ? styles.up : styles.down}`}>{KIND_LABEL[a.kind]}</span>
              <span className={styles.alertBody}>
                <span className={styles.alertTitle}>
                  {showProject ? (
                    <a href={`/projects/${a.projectId}`} className={ui.textLink}>
                      {a.title}
                    </a>
                  ) : (
                    a.title
                  )}
                </span>
                <span className={ui.muted}>{a.when}</span>
                {a.detail ? (
                  <details className={styles.edit}>
                    <summary>Details</summary>
                    <pre className={styles.detail}>{a.detail}</pre>
                  </details>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
