"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  BILLING_MODELS,
  CURRENCIES,
  DEAL_STAGES,
  billingLabel,
  dealStageLabel,
  formatCurrencyTotals,
  formatMoneyMinor,
  majorToMinor,
  minorToMajorInput,
  type BillingModel,
  type CurrencyCode,
  type DealRow,
  type DealStage,
  type DealsListResponse,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

function slugifyProject(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

export function DealsWorkspace({ initial }: { initial: DealsListResponse }) {
  const router = useRouter();
  const [view, setView] = useState<"board" | "table">("board");
  const [editing, setEditing] = useState<DealRow | null>(null);
  const [openModal, setOpenModal] = useState(false);
  const [converting, setConverting] = useState<DealRow | null>(null);

  // Deal form state
  const [clientId, setClientId] = useState(initial.clients[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [stage, setStage] = useState<DealStage>("lead");
  const [billingModel, setBillingModel] = useState<BillingModel>("fixed");
  const [currency, setCurrency] = useState<CurrencyCode>(initial.clients[0]?.currency ?? "NGN");
  const [valueInput, setValueInput] = useState("");
  const [probability, setProbability] = useState(25);
  const [expectedStart, setExpectedStart] = useState("");
  const [ownerId, setOwnerId] = useState(initial.members[0]?.id ?? "");
  const [notes, setNotes] = useState("");

  // Convert-to-project modal state
  const [projName, setProjName] = useState("");
  const [projSlug, setProjSlug] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [contractTitle, setContractTitle] = useState("");
  const [launchDate, setLaunchDate] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!openModal && !converting) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenModal(false);
        setConverting(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openModal, converting]);

  function openNewDeal() {
    setEditing(null);
    setClientId(initial.clients[0]?.id ?? "");
    setTitle("");
    setStage("lead");
    setBillingModel("fixed");
    setCurrency(initial.clients[0]?.currency ?? "NGN");
    setValueInput("");
    setProbability(25);
    setExpectedStart("");
    setOwnerId(initial.members[0]?.id ?? "");
    setNotes("");
    setError(null);
    setOpenModal(true);
  }

  function openEditDeal(d: DealRow) {
    setEditing(d);
    setClientId(d.clientId);
    setTitle(d.title);
    setStage(d.stage);
    setBillingModel(d.billingModel);
    setCurrency(d.currency);
    setValueInput(minorToMajorInput(d.estimatedValueMinor));
    setProbability(d.probability);
    setExpectedStart(d.expectedStart ?? "");
    setOwnerId(d.ownerId ?? "");
    setNotes(d.notes);
    setError(null);
    setOpenModal(true);
  }

  function openConvertModal(d: DealRow) {
    setConverting(d);
    setProjName(d.title);
    setProjSlug(slugifyProject(d.title));
    setProjDesc(d.notes.slice(0, 280));
    setContractTitle(`${d.title} — SOW`);
    setLaunchDate("");
    setError(null);
  }

  async function handleSaveDeal(e: FormEvent) {
    e.preventDefault();
    if (!clientId) {
      setError("Create or select a client first.");
      return;
    }
    setBusy(true);
    setError(null);
    const body = {
      clientId,
      title: title.trim(),
      stage,
      billingModel,
      currency,
      estimatedValueMinor: majorToMinor(valueInput),
      probability,
      expectedStart: expectedStart || null,
      ownerId: ownerId || null,
      notes: notes.trim(),
    };
    try {
      if (editing) {
        await api(`/erp/deals/${editing.id}`, { body });
      } else {
        await api("/erp/deals", { body });
      }
      setOpenModal(false);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't save deal.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteDeal(d: DealRow) {
    if (!window.confirm(`Delete deal "${d.title}"?`)) return;
    try {
      await api(`/erp/deals/${d.id}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't delete deal.");
      }
    }
  }

  async function handleConvert(e: FormEvent) {
    e.preventDefault();
    if (!converting) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ projectId: string }>(`/erp/deals/${converting.id}/convert`, {
        body: {
          projectId: projSlug.trim(),
          projectName: projName.trim(),
          description: projDesc.trim(),
          contractTitle: contractTitle.trim(),
          targetLaunchDate: launchDate || null,
        },
      });
      setConverting(null);
      router.push(`/projects/${res.projectId}`);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't provision project from deal.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={ui.page}>
      <PageHeader
        title="Deals & Scoping Pipeline"
        subtitle="Track prospective client engagements from discovery to signed SOW and provision projects in one click."
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/clients" className={ui.secondaryButton}>
              Clients
            </Link>
            <button type="button" className={ui.primaryButton} onClick={openNewDeal}>
              + New deal
            </button>
          </div>
        }
      />

      <section className={ui.metrics} aria-label="Pipeline summary">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Open pipeline</span>
          <span className={`${ui.metricValue} ${styles.mono}`} style={{ fontSize: "1.25rem" }}>
            {formatCurrencyTotals(initial.summary.openByCurrency)}
          </span>
          <span className={ui.metricNote}>{initial.summary.openCount} active opportunities</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Weighted forecast</span>
          <span className={`${ui.metricValue} ${styles.mono}`} style={{ fontSize: "1.25rem" }}>
            {formatCurrencyTotals(initial.summary.weightedByCurrency)}
          </span>
          <span className={ui.metricNote}>Adjusted by win probability</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Won value</span>
          <span className={`${ui.metricValue} ${styles.mono}`} style={{ fontSize: "1.25rem" }}>
            {formatCurrencyTotals(initial.summary.wonByCurrency)}
          </span>
          <span className={ui.metricNote}>{initial.summary.wonCount} won engagements</span>
        </div>
      </section>

      <div className={styles.toolbar}>
        <div className={styles.pills} role="tablist" aria-label="Pipeline view">
          <button
            type="button"
            role="tab"
            aria-selected={view === "board"}
            className={view === "board" ? styles.pillOn : styles.pill}
            onClick={() => setView("board")}
          >
            Board
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "table"}
            className={view === "table" ? styles.pillOn : styles.pill}
            onClick={() => setView("table")}
          >
            Table
          </button>
        </div>
        {initial.clients.length === 0 ? (
          <Link href="/clients" className={styles.badgeWarning}>
            Add a client first to create deals
          </Link>
        ) : null}
      </div>

      {view === "board" ? (
        <div className={styles.board}>
          {DEAL_STAGES.map((col) => {
            const items = initial.deals.filter((d) => d.stage === col.value);
            return (
              <div key={col.value} className={styles.column}>
                <div className={styles.colHead}>
                  <span className={styles.colTitle}>{col.label}</span>
                  <span className={styles.colCount}>{items.length}</span>
                </div>
                {items.length === 0 ? (
                  <span className={styles.muted}>No deals</span>
                ) : (
                  items.map((d) => (
                    <article key={d.id} className={styles.dealCard}>
                      <div className={styles.dealTitle}>{d.title}</div>
                      <Link href={`/clients/${d.clientId}`} className={styles.muted}>
                        {d.clientName}
                      </Link>
                      <div className={styles.dealMeta}>
                        <span className={styles.mono} style={{ fontWeight: 600 }}>
                          {formatMoneyMinor(d.estimatedValueMinor, d.currency)}
                        </span>
                        <span className={styles.badge}>{d.probability}%</span>
                      </div>
                      <div className={styles.muted}>{billingLabel(d.billingModel)}</div>
                      <div className={styles.dealActions}>
                        <button type="button" className={styles.miniBtn} onClick={() => openEditDeal(d)}>
                          Edit
                        </button>
                        {d.convertedProjectId ? (
                          <Link href={`/projects/${d.convertedProjectId}`} className={styles.miniPrimary}>
                            Open project
                          </Link>
                        ) : d.stage !== "lost" ? (
                          <button type="button" className={styles.miniPrimary} onClick={() => openConvertModal(d)}>
                            Won → Project
                          </button>
                        ) : null}
                      </div>
                    </article>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <section className={`${ui.card} ${ui.tableCard}`}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Deal</th>
                <th scope="col">Client</th>
                <th scope="col">Stage</th>
                <th scope="col">Model</th>
                <th scope="col">Value</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {initial.deals.map((d) => (
                <tr key={d.id}>
                  <td data-label="Deal">
                    <strong>{d.title}</strong>
                  </td>
                  <td data-label="Client">
                    <Link href={`/clients/${d.clientId}`} className={styles.link}>
                      {d.clientName}
                    </Link>
                  </td>
                  <td data-label="Stage">
                    <span className={d.stage === "won" ? styles.badgeSuccess : styles.badge}>
                      {dealStageLabel(d.stage)} ({d.probability}%)
                    </span>
                  </td>
                  <td data-label="Model">{billingLabel(d.billingModel)}</td>
                  <td data-label="Value" className={styles.mono}>
                    {formatMoneyMinor(d.estimatedValueMinor, d.currency)}
                  </td>
                  <td data-label="Action">
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button type="button" className={styles.miniBtn} onClick={() => openEditDeal(d)}>
                        Edit
                      </button>
                      {d.convertedProjectId ? (
                        <Link href={`/projects/${d.convertedProjectId}`} className={styles.miniPrimary}>
                          Project
                        </Link>
                      ) : d.stage !== "lost" ? (
                        <button type="button" className={styles.miniPrimary} onClick={() => openConvertModal(d)}>
                          Won → Project
                        </button>
                      ) : null}
                      <button type="button" className={styles.miniDanger} onClick={() => handleDeleteDeal(d)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {openModal ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label={editing ? "Edit deal" : "New deal"}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenModal(false);
          }}
        >
          <form className={styles.modal} onSubmit={handleSaveDeal}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>{editing ? "Edit deal" : "New deal"}</h2>
              <button type="button" className={styles.miniBtn} onClick={() => setOpenModal(false)}>
                Close
              </button>
            </div>
            <div className={styles.modalBody}>
              {error ? (
                <div className={styles.error} role="alert">
                  {error}
                </div>
              ) : null}

              <label className={styles.field}>
                <span>Client organization</span>
                <select
                  required
                  value={clientId}
                  onChange={(e) => {
                    setClientId(e.target.value);
                    const picked = initial.clients.find((c) => c.id === e.target.value);
                    if (picked && !editing) setCurrency(picked.currency);
                  }}
                >
                  <option value="">Select client…</option>
                  {initial.clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.currency})
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span>Deal / engagement title</span>
                <input
                  type="text"
                  required
                  maxLength={180}
                  placeholder="e.g. SPSEMS Campus Deployment v2"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>

              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Stage</span>
                  <select
                    value={stage}
                    onChange={(e) => {
                      const next = e.target.value as DealStage;
                      setStage(next);
                      const def = DEAL_STAGES.find((s) => s.value === next);
                      if (def) setProbability(def.defaultProb);
                    }}
                  >
                    {DEAL_STAGES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  <span>Billing model</span>
                  <select value={billingModel} onChange={(e) => setBillingModel(e.target.value as BillingModel)}>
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
                  <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  <span>Estimated value ({currency})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 2500000"
                    value={valueInput}
                    onChange={(e) => setValueInput(e.target.value)}
                  />
                </label>
              </div>

              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Win probability ({probability}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={probability}
                    onChange={(e) => setProbability(Number(e.target.value))}
                  />
                </label>

                <label className={styles.field}>
                  <span>Expected kickoff</span>
                  <input type="date" value={expectedStart} onChange={(e) => setExpectedStart(e.target.value)} />
                </label>
              </div>

              <label className={styles.field}>
                <span>Deal owner</span>
                <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                  <option value="">Unassigned</option>
                  {initial.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span>Scope &amp; discovery notes</span>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
            </div>
            <div className={styles.modalFoot}>
              <button type="button" className={styles.miniBtn} onClick={() => setOpenModal(false)}>
                Cancel
              </button>
              <button type="submit" className={styles.miniPrimary} disabled={busy}>
                {busy ? "Saving…" : editing ? "Save deal" : "Create deal"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {converting ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Provision project from won deal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConverting(null);
          }}
        >
          <form className={styles.modal} onSubmit={handleConvert}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>Won → Provision Project &amp; Contract</h2>
              <button type="button" className={styles.miniBtn} onClick={() => setConverting(null)}>
                Close
              </button>
            </div>
            <div className={styles.modalBody}>
              {error ? (
                <div className={styles.error} role="alert">
                  {error}
                </div>
              ) : null}
              <p className={styles.muted}>
                Marks <strong>{converting.title}</strong> as Won, creates a Legend Labs project with Staging &amp;
                Production environments, links client <strong>{converting.clientName}</strong>, and activates an initial{" "}
                {billingLabel(converting.billingModel)} contract for{" "}
                <strong className={styles.mono}>
                  {formatMoneyMinor(converting.estimatedValueMinor, converting.currency)}
                </strong>
                .
              </p>
              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Project name</span>
                  <input
                    type="text"
                    required
                    value={projName}
                    onChange={(e) => {
                      setProjName(e.target.value);
                      setProjSlug(slugifyProject(e.target.value));
                    }}
                  />
                </label>
                <label className={styles.field}>
                  <span>Project slug</span>
                  <input
                    type="text"
                    required
                    pattern="[a-z0-9][a-z0-9-]{0,62}"
                    value={projSlug}
                    onChange={(e) => setProjSlug(e.target.value.toLowerCase())}
                  />
                </label>
              </div>
              <label className={styles.field}>
                <span>Initial contract / SOW title</span>
                <input type="text" required value={contractTitle} onChange={(e) => setContractTitle(e.target.value)} />
              </label>
              <label className={styles.field}>
                <span>Target launch date (optional)</span>
                <input type="date" value={launchDate} onChange={(e) => setLaunchDate(e.target.value)} />
              </label>
              <label className={styles.field}>
                <span>Short project summary</span>
                <textarea value={projDesc} onChange={(e) => setProjDesc(e.target.value)} />
              </label>
            </div>
            <div className={styles.modalFoot}>
              <button type="button" className={styles.miniBtn} onClick={() => setConverting(null)}>
                Cancel
              </button>
              <button type="submit" className={styles.miniPrimary} disabled={busy}>
                {busy ? "Provisioning…" : "Mark Won & Provision Project"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
