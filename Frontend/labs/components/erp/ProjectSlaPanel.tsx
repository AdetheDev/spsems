"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import { SLA_PRIORITIES, type ProjectSlaResponse, type SlaPriority } from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import styles from "./Erp.module.css";

export function ProjectSlaPanel({
  projectId,
  data,
  canManage,
}: {
  projectId: string;
  data: ProjectSlaResponse;
  canManage: boolean;
}) {
  const router = useRouter();
  const [priority, setPriority] = useState<SlaPriority>("high");
  const [firstResponse, setFirstResponse] = useState("60");
  const [resolution, setResolution] = useState("240");
  const [uptimePct, setUptimePct] = useState("99.9");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function savePolicy(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/projects/${encodeURIComponent(projectId)}/sla`, {
        method: "POST",
        body: JSON.stringify({
          priority,
          firstResponseMinutes: Number(firstResponse) || 60,
          resolutionMinutes: Number(resolution) || 240,
          uptimeTargetBps: Math.round((Number(uptimePct) || 99.9) * 100),
        }),
      });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not save SLA policy.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function removePolicy(id: string) {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/sla/${id}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not remove SLA policy.");
      }
    } finally {
      setBusy(false);
    }
  }

  const verdictBadge =
    data.verdict === "passing"
      ? styles.badgeSuccess
      : data.verdict === "breached"
        ? styles.badgeDanger
        : styles.badge;

  return (
    <section className={ui.card} aria-labelledby="sla-heading">
      <div className={styles.sectionHead}>
        <div>
          <h2 id="sla-heading" className={ui.cardTitle}>
            SLA &amp; 30-day uptime compliance
          </h2>
          <p className={styles.sectionSub}>
            Auto-calculated from live uptime checks and shared on the Client Portal certificate.
          </p>
        </div>
        <span className={verdictBadge}>
          {data.uptimePct !== null ? `${data.uptimePct}%` : "No checks"} · Target {data.targetPct}%
        </span>
      </div>

      {data.policies.length > 0 ? (
        <div className={styles.itemList}>
          {data.policies.map((p) => (
            <div key={p.id} className={styles.itemRow}>
              <div className={styles.itemLeft}>
                <div className={styles.itemTitleRow}>
                  <strong>{SLA_PRIORITIES.find((x) => x.value === p.priority)?.label ?? p.priority}</strong>
                  <span className={styles.badge}>First response: {p.firstResponseMinutes}m</span>
                  <span className={styles.badge}>Resolution: {p.resolutionMinutes}m</span>
                  <span className={styles.badgePrimary}>Uptime {(p.uptimeTargetBps / 100).toFixed(2)}%</span>
                </div>
              </div>
              {canManage ? (
                <button
                  type="button"
                  className={styles.dangerBtn}
                  disabled={busy}
                  onClick={() => void removePolicy(p.id)}
                >
                  Remove
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className={styles.emptyBox} style={{ paddingTop: 0 }}>
          No custom SLA targets configured yet (default 99.90% uptime target applies).
        </p>
      )}

      {canManage ? (
        <form className={styles.inlineForm} onSubmit={savePolicy}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="sla-pri">
              Priority
            </label>
            <select
              id="sla-pri"
              className={styles.inlineSelect}
              value={priority}
              onChange={(e) => setPriority(e.target.value as SlaPriority)}
            >
              {SLA_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field} style={{ width: 110 }}>
            <label className={styles.label} htmlFor="sla-resp">
              Resp (min)
            </label>
            <input
              id="sla-resp"
              type="number"
              min="5"
              className={styles.input}
              value={firstResponse}
              onChange={(e) => setFirstResponse(e.target.value)}
              required
            />
          </div>
          <div className={styles.field} style={{ width: 110 }}>
            <label className={styles.label} htmlFor="sla-res">
              Resolve (min)
            </label>
            <input
              id="sla-res"
              type="number"
              min="5"
              className={styles.input}
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              required
            />
          </div>
          <div className={styles.field} style={{ width: 105 }}>
            <label className={styles.label} htmlFor="sla-up">
              Uptime %
            </label>
            <input
              id="sla-up"
              type="number"
              step="0.01"
              min="50"
              max="100"
              className={styles.input}
              value={uptimePct}
              onChange={(e) => setUptimePct(e.target.value)}
              required
            />
          </div>
          <button type="submit" className={ui.secondaryButton} disabled={busy}>
            {busy ? "Saving…" : "Save SLA"}
          </button>
          {error ? <p className={styles.error}>{error}</p> : null}
        </form>
      ) : null}
    </section>
  );
}
