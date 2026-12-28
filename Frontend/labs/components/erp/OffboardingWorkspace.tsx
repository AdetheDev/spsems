"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import { assetKindLabel, type OffboardingMemberRow, type OffboardingResponse } from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

type Receipt = {
  name: string;
  sessionsRevoked: number;
  tokensRevoked: number;
  tasksReassigned: number;
  assetsReclaimed: number;
};

export function OffboardingWorkspace({ initial }: { initial: OffboardingResponse }) {
  const router = useRouter();
  const [target, setTarget] = useState<OffboardingMemberRow | null>(null);
  const [reassignToId, setReassignToId] = useState("");
  const [reclaimAssets, setReclaimAssets] = useState(true);
  const [confirmName, setConfirmName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  function openRunbook(m: OffboardingMemberRow) {
    setTarget(m);
    const others = initial.members.filter((x) => x.id !== m.id);
    setReassignToId(others[0]?.id ?? "");
    setReclaimAssets(true);
    setConfirmName("");
    setError(null);
  }

  async function execute(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    if (confirmName.trim().toLowerCase() !== target.name.trim().toLowerCase()) {
      setError(`Type "${target.name}" to confirm offboarding.`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await api<Receipt>(`/erp/offboarding/${target.id}/execute`, {
        method: "POST",
        body: JSON.stringify({
          reassignToId: reassignToId || null,
          reclaimAssets,
        }),
      });
      setReceipt(res);
      setTarget(null);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Offboarding failed.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={ui.page}>
      <PageHeader
        title="Offboarding runbook"
        subtitle="Atomically revoke sessions & device notification tokens, reassign open tasks, reclaim assigned hardware/seats, and remove Legend Labs access in one auditable step."
        breadcrumb={[{ href: "/team", label: "Team and access" }]}
        actions={
          <Link href="/assets" className={ui.secondaryButton}>
            Assets &amp; licenses
          </Link>
        }
      />

      {receipt ? (
        <section className={ui.card} style={{ padding: 18 }} role="status">
          <strong style={{ color: "var(--color-success)" }}>
            Offboarding completed for {receipt.name}
          </strong>
          <p className={styles.mutedSmall} style={{ marginTop: 6 }}>
            Revoked {receipt.sessionsRevoked} active session(s) &amp; {receipt.tokensRevoked} device notification
            token(s) · Reassigned {receipt.tasksReassigned} open task(s) · Marked {receipt.assetsReclaimed}{" "}
            asset(s) as reclaimed.
          </p>
        </section>
      ) : null}

      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="offboard-table-heading">
        <div className={ui.cardHeader}>
          <h2 id="offboard-table-heading" className={ui.cardTitle}>
            Teammates ({initial.members.length})
          </h2>
        </div>
        <table className={ui.table}>
          <thead>
            <tr>
              <th scope="col">Teammate</th>
              <th scope="col">Sessions &amp; devices</th>
              <th scope="col">Open tasks</th>
              <th scope="col">Assigned assets</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {initial.members.map((m) => (
              <tr key={m.id}>
                <th scope="row" className={ui.rowTitle}>
                  {m.name} {m.isYou ? <span className={styles.badge}>you</span> : null}
                  <div className={styles.mutedSmall}>
                    {m.role} · {m.projectCount} project{m.projectCount === 1 ? "" : "s"}
                  </div>
                </th>
                <td data-label="Sessions">
                  {m.activeSessions} session{m.activeSessions === 1 ? "" : "s"} · {m.deviceTokens} device
                  {m.deviceTokens === 1 ? "" : "s"}
                </td>
                <td data-label="Open tasks" className={styles.money}>
                  {m.openTasks}
                </td>
                <td data-label="Assigned assets">
                  {m.activeAssets.length === 0 ? (
                    <span className={styles.mutedSmall}>None</span>
                  ) : (
                    <div className={styles.pills}>
                      {m.activeAssets.map((a) => (
                        <span key={a.id} className={styles.badge}>
                          {a.name} ({assetKindLabel(a.kind)})
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td data-label="Action">
                  {m.canOffboard ? (
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() => openRunbook(m)}
                    >
                      Run offboarding
                    </button>
                  ) : (
                    <span className={styles.mutedSmall}>Protected</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {target ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label={`Offboard ${target.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setTarget(null);
          }}
        >
          <div className={styles.modal}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>Offboard {target.name}</h2>
              <button type="button" className={ui.secondaryButton} onClick={() => setTarget(null)}>
                Cancel
              </button>
            </div>
            <form className={styles.form} onSubmit={execute}>
              <p className={styles.mutedSmall} style={{ margin: 0 }}>
                This immediately revokes <strong>{target.activeSessions}</strong> session(s) and{" "}
                <strong>{target.deviceTokens}</strong> device notification token(s), removes{" "}
                <strong>{target.name}</strong> from all projects &amp; Legend Labs, and logs an immutable audit
                entry.
              </p>

              {target.openTasks > 0 ? (
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ob-reassign">
                    Reassign {target.openTasks} open task(s) to
                  </label>
                  <select
                    id="ob-reassign"
                    className={styles.select}
                    value={reassignToId}
                    onChange={(e) => setReassignToId(e.target.value)}
                  >
                    <option value="">Leave as-is</option>
                    {initial.members
                      .filter((x) => x.id !== target.id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name} ({x.role})
                        </option>
                      ))}
                  </select>
                </div>
              ) : null}

              {target.activeAssets.length > 0 ? (
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={reclaimAssets}
                    onChange={(e) => setReclaimAssets(e.target.checked)}
                  />
                  Mark {target.activeAssets.length} assigned asset(s) as Reclaimed
                </label>
              ) : null}

              <div className={styles.field}>
                <label className={styles.label} htmlFor="ob-confirm">
                  Type <strong>{target.name}</strong> to confirm *
                </label>
                <input
                  id="ob-confirm"
                  className={styles.input}
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                  placeholder={target.name}
                  required
                />
              </div>

              {error ? <p className={styles.error}>{error}</p> : null}

              <div className={styles.formActions}>
                <button type="button" className={ui.secondaryButton} onClick={() => setTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className={styles.dangerBtn} disabled={busy}>
                  {busy ? "Executing…" : "Execute offboarding"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
