"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  BILLING_MODELS,
  CONTRACT_STATUSES,
  CR_STATUSES,
  CURRENCIES,
  MILESTONE_STATUSES,
  billingLabel,
  crStatusLabel,
  formatMoneyMinor,
  majorToMinor,
  milestoneStatusLabel,
  type BillingModel,
  type ChangeRequestStatus,
  type ContractStatus,
  type CurrencyCode,
  type MilestoneStatus,
  type ProjectCommercialResponse,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import styles from "./Erp.module.css";

function milestoneBadge(s: MilestoneStatus): string {
  if (s === "approved" || s === "invoiced") return styles.badgeSuccess;
  if (s === "client_review" || s === "in_progress") return styles.badgeWarning;
  return styles.badge;
}

function crBadge(s: ChangeRequestStatus): string {
  if (s === "approved") return styles.badgeSuccess;
  if (s === "sent") return styles.badgeWarning;
  if (s === "declined") return styles.badgeDanger;
  return styles.badge;
}

export function ProjectCommercialPanel({
  projectId,
  data,
}: {
  projectId: string;
  data: ProjectCommercialResponse;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  // Client & launch date quick-link
  const [clientId, setClientId] = useState(data.client?.id ?? "");
  const [launchDate, setLaunchDate] = useState(data.targetLaunchDate ?? "");
  const [linkBusy, setLinkBusy] = useState(false);

  // Add Contract form
  const [showContract, setShowContract] = useState(false);
  const [cTitle, setCTitle] = useState("");
  const [cModel, setCModel] = useState<BillingModel>("fixed");
  const [cCurrency, setCCurrency] = useState<CurrencyCode>(data.client?.currency ?? "NGN");
  const [cValue, setCValue] = useState("");
  const [cRetainer, setCRetainer] = useState("");
  const [cStart, setCStart] = useState("");
  const [cRenewal, setCRenewal] = useState("");
  const [cBusy, setCBusy] = useState(false);

  // Add Milestone form
  const [showMilestone, setShowMilestone] = useState(false);
  const [mTitle, setMTitle] = useState("");
  const [mDesc, setMDesc] = useState("");
  const [mDue, setMDue] = useState("");
  const [mAmount, setMAmount] = useState("");
  const [mCurrency, setMCurrency] = useState<CurrencyCode>(data.client?.currency ?? "NGN");
  const [mContractId, setMContractId] = useState(data.contracts[0]?.id ?? "");
  const [mBusy, setMBusy] = useState(false);

  // Add Change Request form
  const [showCr, setShowCr] = useState(false);
  const [crTitle, setCrTitle] = useState("");
  const [crScope, setCrScope] = useState("");
  const [crHours, setCrHours] = useState("0");
  const [crAmount, setCrAmount] = useState("");
  const [crDays, setCrDays] = useState("0");
  const [crCurrency, setCrCurrency] = useState<CurrencyCode>(data.client?.currency ?? "NGN");
  const [crBusy, setCrBusy] = useState(false);

  async function saveClientLink(e: FormEvent) {
    e.preventDefault();
    setLinkBusy(true);
    setError(null);
    try {
      await api(`/erp/projects/${projectId}/client`, {
        body: { clientId: clientId || null, targetLaunchDate: launchDate || null },
      });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't link client.");
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleAddContract(e: FormEvent) {
    e.preventDefault();
    setCBusy(true);
    setError(null);
    try {
      await api(`/erp/projects/${projectId}/contracts`, {
        body: {
          clientId: clientId || data.client?.id || null,
          title: cTitle.trim(),
          billingModel: cModel,
          status: "active",
          currency: cCurrency,
          totalValueMinor: majorToMinor(cValue),
          monthlyRetainerMinor: cRetainer ? majorToMinor(cRetainer) : null,
          startDate: cStart || null,
          renewalDate: cRenewal || null,
        },
      });
      setShowContract(false);
      setCTitle("");
      setCValue("");
      setCRetainer("");
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't add contract.");
    } finally {
      setCBusy(false);
    }
  }

  async function updateContractStatus(k: ProjectCommercialResponse["contracts"][number], nextStatus: ContractStatus) {
    setError(null);
    try {
      await api(`/erp/contracts/${k.id}`, {
        body: {
          clientId: k.clientId,
          title: k.title,
          billingModel: k.billingModel,
          status: nextStatus,
          currency: k.currency,
          totalValueMinor: k.totalValueMinor,
          monthlyRetainerMinor: k.monthlyRetainerMinor,
          includedHoursMonthly: k.includedHoursMonthly,
          startDate: k.startDate,
          endDate: k.endDate,
          renewalDate: k.renewalDate,
          documentUrl: k.documentUrl,
          notes: k.notes,
        },
      });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't update contract.");
    }
  }

  async function handleAddMilestone(e: FormEvent) {
    e.preventDefault();
    setMBusy(true);
    setError(null);
    try {
      await api(`/erp/projects/${projectId}/milestones`, {
        body: {
          contractId: mContractId || null,
          title: mTitle.trim(),
          description: mDesc.trim(),
          dueDate: mDue || null,
          amountMinor: majorToMinor(mAmount),
          currency: mCurrency,
          status: "planned",
        },
      });
      setShowMilestone(false);
      setMTitle("");
      setMDesc("");
      setMDue("");
      setMAmount("");
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't add milestone.");
    } finally {
      setMBusy(false);
    }
  }

  async function updateMilestoneStatus(m: ProjectCommercialResponse["milestones"][number], nextStatus: MilestoneStatus) {
    setError(null);
    try {
      await api(`/erp/milestones/${m.id}`, {
        body: {
          contractId: m.contractId,
          title: m.title,
          description: m.description,
          dueDate: m.dueDate,
          amountMinor: m.amountMinor ?? 0,
          currency: m.currency ?? "NGN",
          status: nextStatus,
        },
      });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't update milestone.");
    }
  }

  async function removeMilestone(id: string) {
    if (!window.confirm("Remove this milestone?")) return;
    try {
      await api(`/erp/milestones/${id}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't remove milestone.");
    }
  }

  async function handleAddCr(e: FormEvent) {
    e.preventDefault();
    setCrBusy(true);
    setError(null);
    try {
      await api(`/erp/projects/${projectId}/change-requests`, {
        body: {
          contractId: data.contracts[0]?.id ?? null,
          title: crTitle.trim(),
          scopeSummary: crScope.trim(),
          extraHours: Number(crHours) || 0,
          amountMinor: majorToMinor(crAmount),
          currency: crCurrency,
          timelineDaysDelta: Number(crDays) || 0,
          status: "draft",
        },
      });
      setShowCr(false);
      setCrTitle("");
      setCrScope("");
      setCrHours("0");
      setCrAmount("");
      setCrDays("0");
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't log change request.");
    } finally {
      setCrBusy(false);
    }
  }

  async function updateCrStatus(
    cr: ProjectCommercialResponse["changeRequests"][number],
    nextStatus: ChangeRequestStatus,
  ) {
    setError(null);
    try {
      await api(`/erp/change-requests/${cr.id}`, {
        body: {
          contractId: cr.contractId,
          title: cr.title,
          scopeSummary: cr.scopeSummary,
          extraHours: cr.extraHours,
          amountMinor: cr.amountMinor,
          currency: cr.currency,
          timelineDaysDelta: cr.timelineDaysDelta,
          status: nextStatus,
        },
      });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't update change request.");
    }
  }

  return (
    <div className={styles.stack}>
      {error ? (
        <div className={styles.error} role="alert">
          {error}
        </div>
      ) : null}

      {/* 1. Client & Contract Commercial Card (Owner & Admin only) */}
      {data.canManage ? (
        <section className={ui.card} aria-labelledby="commercial-heading">
          <div className={ui.cardHeader}>
            <h2 id="commercial-heading" className={ui.cardTitle}>
              Commercial &amp; contracts
            </h2>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {data.client ? (
                <Link href={`/clients/${data.client.id}`} className={styles.miniBtn}>
                  Open {data.client.name}
                </Link>
              ) : null}
              <button
                type="button"
                className={styles.miniPrimary}
                onClick={() => setShowContract((v) => !v)}
              >
                {showContract ? "Cancel" : "+ Add contract"}
              </button>
            </div>
          </div>

          <form onSubmit={saveClientLink} className={styles.inlineForm}>
            <label className={styles.field} style={{ flex: "1 1 200px" }}>
              <span>Client organization</span>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">Internal / no client linked</option>
                {data.clients.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.name} ({cl.currency})
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field} style={{ flex: "0 1 160px" }}>
              <span>Target launch date</span>
              <input type="date" value={launchDate} onChange={(e) => setLaunchDate(e.target.value)} />
            </label>
            <button type="submit" className={styles.miniBtn} disabled={linkBusy}>
              {linkBusy ? "Saving…" : "Save link"}
            </button>
          </form>

          {showContract ? (
            <form onSubmit={handleAddContract} className={styles.modalBody} style={{ borderTop: "1px solid var(--color-border)" }}>
              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Contract / SOW title</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Phase 1 Build SOW"
                    value={cTitle}
                    onChange={(e) => setCTitle(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  <span>Billing model</span>
                  <select value={cModel} onChange={(e) => setCModel(e.target.value as BillingModel)}>
                    {BILLING_MODELS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Currency</span>
                  <select value={cCurrency} onChange={(e) => setCCurrency(e.target.value as CurrencyCode)}>
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>Total contract value ({cCurrency})</span>
                  <input type="number" min="0" step="0.01" value={cValue} onChange={(e) => setCValue(e.target.value)} />
                </label>
              </div>
              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Start date</span>
                  <input type="date" value={cStart} onChange={(e) => setCStart(e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span>Renewal / end date</span>
                  <input type="date" value={cRenewal} onChange={(e) => setCRenewal(e.target.value)} />
                </label>
              </div>
              {cModel === "retainer" ? (
                <label className={styles.field}>
                  <span>Monthly retainer fee ({cCurrency})</span>
                  <input type="number" min="0" step="0.01" value={cRetainer} onChange={(e) => setCRetainer(e.target.value)} />
                </label>
              ) : null}
              <div>
                <button type="submit" className={styles.miniPrimary} disabled={cBusy}>
                  {cBusy ? "Saving…" : "Save contract"}
                </button>
              </div>
            </form>
          ) : null}

          {data.contracts.length === 0 ? (
            <p className={ui.muted} style={{ padding: "12px 14px" }}>
              No contracts attached yet. Link a client above, then add a Fixed-price, Retainer, T&amp;M, or SaaS contract.
            </p>
          ) : (
            data.contracts.map((k) => (
              <div key={k.id} className={styles.itemRow}>
                <div className={styles.itemMain}>
                  <div className={styles.itemTitleRow}>
                    <strong>{k.title}</strong>
                    <span className={styles.badgePrimary}>{billingLabel(k.billingModel)}</span>
                  </div>
                  <span className={styles.muted}>
                    {k.clientName}
                    {k.startDate ? ` · Start ${k.startDate}` : ""}
                    {k.renewalDate ? ` · Renewal ${k.renewalDate}` : ""}
                  </span>
                </div>
                <div className={styles.itemRight}>
                  <span className={styles.mono} style={{ fontWeight: 600 }}>
                    {formatMoneyMinor(k.totalValueMinor, k.currency)}
                  </span>
                  <select
                    aria-label={`Status for ${k.title}`}
                    className={styles.inlineSelect}
                    value={k.status}
                    onChange={(e) => updateContractStatus(k, e.target.value as ContractStatus)}
                  >
                    {CONTRACT_STATUSES.filter((s) => s.value !== "cancelled" || data.isOwner).map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))
          )}
        </section>
      ) : null}

      {/* 2. Deliverable Milestones (Visible to everyone; monetary amounts shown to Owner/Admin only) */}
      <section className={ui.card} aria-labelledby="milestones-heading">
        <div className={ui.cardHeader}>
          <h2 id="milestones-heading" className={ui.cardTitle}>
            Deliverable milestones ({data.milestones.length})
          </h2>
          {data.canManage ? (
            <button
              type="button"
              className={styles.miniPrimary}
              onClick={() => setShowMilestone((v) => !v)}
            >
              {showMilestone ? "Cancel" : "+ Add milestone"}
            </button>
          ) : null}
        </div>

        {showMilestone && data.canManage ? (
          <form onSubmit={handleAddMilestone} className={styles.modalBody} style={{ borderTop: "1px solid var(--color-border)" }}>
            <div className={styles.grid2}>
              <label className={styles.field}>
                <span>Milestone title</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. M1 — Architecture & Beta Release"
                  value={mTitle}
                  onChange={(e) => setMTitle(e.target.value)}
                />
              </label>
              <label className={styles.field}>
                <span>Due date</span>
                <input type="date" value={mDue} onChange={(e) => setMDue(e.target.value)} />
              </label>
            </div>
            <div className={styles.grid2}>
              <label className={styles.field}>
                <span>Milestone fee ({mCurrency})</span>
                <input type="number" min="0" step="0.01" value={mAmount} onChange={(e) => setMAmount(e.target.value)} />
              </label>
              <label className={styles.field}>
                <span>Currency</span>
                <select value={mCurrency} onChange={(e) => setMCurrency(e.target.value as CurrencyCode)}>
                  {CURRENCIES.map((cur) => (
                    <option key={cur} value={cur}>
                      {cur}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {data.contracts.length > 0 ? (
              <label className={styles.field}>
                <span>Contract</span>
                <select value={mContractId} onChange={(e) => setMContractId(e.target.value)}>
                  <option value="">Not linked to a contract</option>
                  {data.contracts.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className={styles.field}>
              <span>Deliverable acceptance criteria</span>
              <textarea value={mDesc} onChange={(e) => setMDesc(e.target.value)} />
            </label>
            <div>
              <button type="submit" className={styles.miniPrimary} disabled={mBusy}>
                {mBusy ? "Adding…" : "Save milestone"}
              </button>
            </div>
          </form>
        ) : null}

        {data.milestones.length === 0 ? (
          <p className={ui.muted} style={{ padding: "12px 14px" }}>
            No deliverable milestones scheduled yet.
          </p>
        ) : (
          data.milestones.map((m) => (
            <div key={m.id} className={styles.itemRow}>
              <div className={styles.itemMain}>
                <div className={styles.itemTitleRow}>
                  <strong>{m.title}</strong>
                  <span className={milestoneBadge(m.status)}>{milestoneStatusLabel(m.status)}</span>
                  <span className={`${styles.badge} ${styles.mono}`}>
                    {m.tasksDone}/{m.tasksTotal} tasks
                  </span>
                </div>
                {m.description ? <span className={styles.muted}>{m.description}</span> : null}
                <span className={styles.muted}>
                  {m.dueDate ? `Due ${m.dueDate}` : "No due date"}
                  {m.approvedByName ? ` · Approved by ${m.approvedByName}` : ""}
                </span>
              </div>
              <div className={styles.itemRight}>
                {data.canManage && m.amountMinor !== null ? (
                  <span className={styles.mono} style={{ fontWeight: 600 }}>
                    {formatMoneyMinor(m.amountMinor, m.currency)}
                  </span>
                ) : null}
                <Link
                  href={`/tasks?new=1&project=${encodeURIComponent(projectId)}&refKind=milestone&refId=${encodeURIComponent(m.id)}&refLabel=${encodeURIComponent(m.title)}`}
                  className={styles.miniBtn}
                >
                  + Task
                </Link>
                {data.canManage ? (
                  <>
                    <select
                      aria-label={`Status for ${m.title}`}
                      className={styles.inlineSelect}
                      value={m.status}
                      onChange={(e) => updateMilestoneStatus(m, e.target.value as MilestoneStatus)}
                    >
                      {MILESTONE_STATUSES.map((st) => (
                        <option key={st.value} value={st.value}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                    <button type="button" className={styles.miniDanger} onClick={() => removeMilestone(m.id)}>
                      Remove
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ))
        )}
      </section>

      {/* 3. Billable Change Requests (Owner & Admin only) */}
      {data.canManage ? (
        <section className={ui.card} aria-labelledby="cr-heading">
          <div className={ui.cardHeader}>
            <h2 id="cr-heading" className={ui.cardTitle}>
              Billable change requests ({data.changeRequests.length})
            </h2>
            <button type="button" className={styles.miniPrimary} onClick={() => setShowCr((v) => !v)}>
              {showCr ? "Cancel" : "+ Log change request"}
            </button>
          </div>

          {showCr ? (
            <form onSubmit={handleAddCr} className={styles.modalBody} style={{ borderTop: "1px solid var(--color-border)" }}>
              <label className={styles.field}>
                <span>Change request title</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Add SMS verification module"
                  value={crTitle}
                  onChange={(e) => setCrTitle(e.target.value)}
                />
              </label>
              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Extra effort (hours)</span>
                  <input type="number" min="0" step="0.5" value={crHours} onChange={(e) => setCrHours(e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span>Timeline impact (days)</span>
                  <input type="number" value={crDays} onChange={(e) => setCrDays(e.target.value)} />
                </label>
              </div>
              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Currency</span>
                  <select value={crCurrency} onChange={(e) => setCrCurrency(e.target.value as CurrencyCode)}>
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>Additional cost ({crCurrency})</span>
                  <input type="number" min="0" step="0.01" value={crAmount} onChange={(e) => setCrAmount(e.target.value)} />
                </label>
              </div>
              <label className={styles.field}>
                <span>Scope summary</span>
                <textarea value={crScope} onChange={(e) => setCrScope(e.target.value)} />
              </label>
              <div>
                <button type="submit" className={styles.miniPrimary} disabled={crBusy}>
                  {crBusy ? "Saving…" : "Log change request"}
                </button>
              </div>
            </form>
          ) : null}

          {data.changeRequests.length === 0 ? (
            <p className={ui.muted} style={{ padding: "12px 14px" }}>
              No out-of-scope change requests logged yet.
            </p>
          ) : (
            data.changeRequests.map((cr) => (
              <div key={cr.id} className={styles.itemRow}>
                <div className={styles.itemMain}>
                  <div className={styles.itemTitleRow}>
                    <strong>{cr.title}</strong>
                    <span className={crBadge(cr.status)}>{crStatusLabel(cr.status)}</span>
                    <span className={`${styles.badge} ${styles.mono}`}>
                      +{cr.extraHours}h · {cr.timelineDaysDelta >= 0 ? `+${cr.timelineDaysDelta}d` : `${cr.timelineDaysDelta}d`}
                    </span>
                  </div>
                  {cr.scopeSummary ? <span className={styles.muted}>{cr.scopeSummary}</span> : null}
                  <span className={styles.muted}>
                    Logged by {cr.createdByName}
                    {cr.decidedByName ? ` · Decided by ${cr.decidedByName}` : ""}
                  </span>
                </div>
                <div className={styles.itemRight}>
                  <span className={styles.mono} style={{ fontWeight: 600 }}>
                    {formatMoneyMinor(cr.amountMinor, cr.currency)}
                  </span>
                  <select
                    aria-label={`Status for ${cr.title}`}
                    className={styles.inlineSelect}
                    value={cr.status}
                    onChange={(e) => updateCrStatus(cr, e.target.value as ChangeRequestStatus)}
                  >
                    {CR_STATUSES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))
          )}
        </section>
      ) : null}
    </div>
  );
}
