"use client";

import { useState } from "react";
import {
  crStatusLabel,
  formatMoneyMinor,
  formatShortDate,
  invoiceStatusLabel,
  milestoneStatusLabel,
  type ClientPortalData,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import styles from "./Erp.module.css";

export function ClientPortalView({
  slug,
  token,
  initial,
}: {
  slug: string;
  token: string;
  initial: ClientPortalData;
}) {
  const [data, setData] = useState<ClientPortalData>(initial);
  const [signerName, setSignerName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshPortal() {
    const res = await fetch(`/api/erp/portal/${encodeURIComponent(slug)}`, {
      headers: { "X-Client-Portal-Token": token },
      cache: "no-store",
    });
    if (res.ok) {
      setData((await res.json()) as ClientPortalData);
    }
  }

  async function signOffMilestone(milestoneId: string) {
    setError(null);
    setFeedback(null);
    if (signerName.trim().length < 2) {
      setError("Enter your full name above before signing off a deliverable.");
      return;
    }
    setBusyId(milestoneId);
    try {
      const res = await fetch(
        `/api/erp/portal/${encodeURIComponent(slug)}/milestones/${milestoneId}/approve`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Client-Portal-Token": token,
          },
          body: JSON.stringify({ signerName: signerName.trim() }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? "Could not approve milestone.");
      }
      setFeedback("Deliverable sign-off recorded. Thank you!");
      await refreshPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve milestone.");
    } finally {
      setBusyId(null);
    }
  }

  async function decideCr(crId: string, outcome: "approved" | "declined") {
    setError(null);
    setFeedback(null);
    if (signerName.trim().length < 2) {
      setError("Enter your full name above before approving or declining a change request.");
      return;
    }
    setBusyId(crId);
    try {
      const res = await fetch(
        `/api/erp/portal/${encodeURIComponent(slug)}/change-requests/${crId}/decide`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Client-Portal-Token": token,
          },
          body: JSON.stringify({ signerName: signerName.trim(), outcome }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? "Could not record decision.");
      }
      setFeedback(`Change request ${outcome}. Thank you!`);
      await refreshPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record decision.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ maxWidth: 1020, margin: "0 auto", padding: "32px 20px 64px" }} className={ui.page}>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 16,
          flexWrap: "wrap",
          paddingBottom: 18,
          borderBottom: "1px solid var(--color-border)",
        }}
      >
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.08em", color: "var(--color-primary)" }}>
            LEGEND LABS · CLIENT PORTAL
          </div>
          <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(24px, 3vw, 32px)", margin: "6px 0 4px" }}>
            {data.client.name}
          </h1>
          <p className={styles.mutedSmall} style={{ margin: 0 }}>
            Live project milestones, change requests, invoices, and 30-day uptime SLA certificates.
          </p>
        </div>
        <button type="button" className={`${ui.secondaryButton} ${styles.noPrint}`} onClick={() => window.print()}>
          Print / Save SLA &amp; Summary PDF
        </button>
      </header>

      {/* Client Signer Box */}
      <section className={`${ui.card} ${styles.noPrint}`} style={{ padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <label className={styles.label} htmlFor="portal-signer" style={{ whiteSpace: "nowrap" }}>
            Your full name (for deliverable / change order sign-off):
          </label>
          <input
            id="portal-signer"
            className={styles.input}
            style={{ maxWidth: 320 }}
            placeholder="e.g. Dr. Adaeze Okonkwo"
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
          />
        </div>
        {feedback ? (
          <p style={{ margin: "10px 0 0", color: "var(--color-success)", fontSize: 13, fontWeight: 600 }}>
            {feedback}
          </p>
        ) : null}
        {error ? (
          <p className={styles.error} style={{ margin: "10px 0 0" }}>
            {error}
          </p>
        ) : null}
      </section>

      {/* Projects & 30-Day Uptime SLA Certificates */}
      <section className={ui.card} aria-labelledby="portal-sla-heading">
        <div className={styles.sectionHead}>
          <div>
            <h2 id="portal-sla-heading" className={ui.cardTitle}>
              Projects &amp; 30-day Uptime SLA Certificate
            </h2>
            <p className={styles.sectionSub}>Automated availability telemetry from Legend Labs monitoring.</p>
          </div>
        </div>
        {data.projects.length === 0 ? (
          <p className={styles.emptyBox}>No active projects linked yet.</p>
        ) : (
          <div className={styles.itemList}>
            {data.projects.map((p) => {
              const sla = p.sla;
              return (
                <div key={p.id} className={styles.itemRow}>
                  <div className={styles.itemLeft}>
                    <div className={styles.itemTitleRow}>
                      <strong>{p.name}</strong>
                      {p.stage ? <span className={styles.badge}>{p.stage.replace("_", " ")}</span> : null}
                      {sla ? (
                        <span
                          className={
                            sla.verdict === "passing"
                              ? styles.badgeSuccess
                              : sla.verdict === "breached"
                                ? styles.badgeDanger
                                : styles.badge
                          }
                        >
                          {sla.uptimePct !== null ? `${sla.uptimePct}% uptime` : "Monitoring active"} · Target{" "}
                          {sla.targetPct}%
                        </span>
                      ) : null}
                    </div>
                    {p.summary ? <span className={styles.mutedSmall}>{p.summary}</span> : null}
                    {sla && sla.environments.length > 0 ? (
                      <div className={styles.pills} style={{ marginTop: 4 }}>
                        {sla.environments.map((e) => (
                          <span key={e.id} className={e.healthy ? styles.badgeSuccess : styles.badgeWarning}>
                            {e.name}: {e.uptimePct !== null ? `${e.uptimePct}%` : e.healthy ? "Healthy" : "Attention"}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Deliverable Milestones */}
      <section className={ui.card} aria-labelledby="portal-ms-heading">
        <div className={styles.sectionHead}>
          <div>
            <h2 id="portal-ms-heading" className={ui.cardTitle}>
              Deliverable milestones ({data.milestones.length})
            </h2>
            <p className={styles.sectionSub}>Review completed deliverables and sign off directly.</p>
          </div>
        </div>
        {data.milestones.length === 0 ? (
          <p className={styles.emptyBox}>No milestones scheduled yet.</p>
        ) : (
          <div className={styles.itemList}>
            {data.milestones.map((m) => (
              <div key={m.id} className={styles.itemRow}>
                <div className={styles.itemLeft}>
                  <div className={styles.itemTitleRow}>
                    <strong>{m.title}</strong>
                    <span className={styles.badge}>{m.projectName}</span>
                    <span
                      className={
                        m.status === "approved" || m.status === "invoiced"
                          ? styles.badgeSuccess
                          : m.status === "client_review"
                            ? styles.badgeWarning
                            : styles.badge
                      }
                    >
                      {milestoneStatusLabel(m.status)}
                    </span>
                  </div>
                  <span className={styles.mutedSmall}>
                    {m.dueDate ? `Due ${formatShortDate(m.dueDate)}` : "No fixed date"}
                    {m.description ? ` · ${m.description}` : ""}
                    {m.approvedByName ? ` · Signed off by ${m.approvedByName}` : ""}
                  </span>
                </div>
                {m.canSignOff ? (
                  <button
                    type="button"
                    className={`${ui.primaryButton} ${styles.noPrint}`}
                    disabled={busyId === m.id}
                    onClick={() => void signOffMilestone(m.id)}
                  >
                    {busyId === m.id ? "Signing off…" : "Sign off deliverable"}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Change Requests */}
      {data.changeRequests.length > 0 ? (
        <section className={ui.card} aria-labelledby="portal-cr-heading">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="portal-cr-heading" className={ui.cardTitle}>
                Change orders ({data.changeRequests.length})
              </h2>
            </div>
          </div>
          <div className={styles.itemList}>
            {data.changeRequests.map((cr) => (
              <div key={cr.id} className={styles.itemRow}>
                <div className={styles.itemLeft}>
                  <div className={styles.itemTitleRow}>
                    <strong>{cr.title}</strong>
                    <span className={styles.money}>{formatMoneyMinor(cr.amountMinor, cr.currency)}</span>
                    <span
                      className={
                        cr.status === "approved"
                          ? styles.badgeSuccess
                          : cr.status === "declined"
                            ? styles.badgeDanger
                            : styles.badgeWarning
                      }
                    >
                      {crStatusLabel(cr.status)}
                    </span>
                  </div>
                  <span className={styles.mutedSmall}>
                    {cr.projectName}
                    {cr.timelineDaysDelta ? ` · +${cr.timelineDaysDelta}d timeline` : ""}
                    {cr.scopeSummary ? ` · ${cr.scopeSummary}` : ""}
                  </span>
                </div>
                {cr.canDecide ? (
                  <div className={`${styles.itemRight} ${styles.noPrint}`}>
                    <button
                      type="button"
                      className={ui.primaryButton}
                      disabled={busyId === cr.id}
                      onClick={() => void decideCr(cr.id, "approved")}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      disabled={busyId === cr.id}
                      onClick={() => void decideCr(cr.id, "declined")}
                    >
                      Decline
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Invoices */}
      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="portal-inv-heading">
        <div className={ui.cardHeader}>
          <h2 id="portal-inv-heading" className={ui.cardTitle}>
            Invoices ({data.invoices.length})
          </h2>
        </div>
        {data.invoices.length === 0 ? (
          <p className={styles.emptyBox}>No invoices issued yet.</p>
        ) : (
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Invoice</th>
                <th scope="col">Issued / Due</th>
                <th scope="col">Total</th>
                <th scope="col">Balance</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((inv) => (
                <tr key={inv.id}>
                  <th scope="row" className={ui.rowTitle}>
                    {inv.invoiceNumber}
                    {inv.projectName ? <div className={styles.mutedSmall}>{inv.projectName}</div> : null}
                  </th>
                  <td>
                    {formatShortDate(inv.issueDate)} / Due {formatShortDate(inv.dueDate)}
                  </td>
                  <td className={styles.money}>{formatMoneyMinor(inv.totalMinor, inv.currency)}</td>
                  <td className={styles.money}>
                    {inv.balanceMinor > 0 ? formatMoneyMinor(inv.balanceMinor, inv.currency) : "Paid"}
                  </td>
                  <td>
                    <span
                      className={
                        inv.status === "paid"
                          ? styles.badgeSuccess
                          : inv.status === "overdue"
                            ? styles.badgeDanger
                            : inv.status === "part_paid"
                              ? styles.badgeWarning
                              : styles.badgePrimary
                      }
                    >
                      {invoiceStatusLabel(inv.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
