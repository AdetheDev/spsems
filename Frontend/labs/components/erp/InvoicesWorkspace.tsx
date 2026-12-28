"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  CURRENCIES,
  PAYMENT_METHODS,
  formatCurrencyTotals,
  formatHours,
  formatMoneyMinor,
  formatShortDate,
  invoiceStatusLabel,
  majorToMinor,
  minorToMajorInput,
  shiftIsoDate,
  type CurrencyCode,
  type InvoiceRow,
  type InvoiceStatus,
  type InvoicesListResponse,
  type PaymentMethod,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

function invBadge(s: InvoiceStatus): string {
  if (s === "paid") return styles.badgeSuccess;
  if (s === "part_paid") return styles.badgeWarning;
  if (s === "overdue") return styles.badgeDanger;
  if (s === "sent") return styles.badgePrimary;
  return styles.badge;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

type ManualLine = { description: string; quantity: string; unitPrice: string };

export function InvoicesWorkspace({ initial }: { initial: InvoicesListResponse }) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Create invoice modal
  const [createOpen, setCreateOpen] = useState(false);
  const [clientId, setClientId] = useState(initial.clients[0]?.id ?? "");
  const [projectId, setProjectId] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(initial.clients[0]?.currency ?? "NGN");
  const [issueDate, setIssueDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState(shiftIsoDate(todayIso(), 14));
  const [taxPct, setTaxPct] = useState("7.5");
  const [invStatus, setInvStatus] = useState<"draft" | "sent">("sent");
  const [notes, setNotes] = useState("Payment due within 14 days. Thank you for working with Legend Labs.");
  const [selectedMilestones, setSelectedMilestones] = useState<string[]>([]);
  const [selectedTimeIds, setSelectedTimeIds] = useState<string[]>([]);
  const [hourlyRate, setHourlyRate] = useState("");
  const [lines, setLines] = useState<ManualLine[]>([
    { description: "", quantity: "1", unitPrice: "" },
  ]);

  // Payment modal
  const [paying, setPaying] = useState<InvoiceRow | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(todayIso());
  const [payMethod, setPayMethod] = useState<PaymentMethod>("bank_transfer");
  const [payRef, setPayRef] = useState("");
  const [payNote, setPayNote] = useState("");

  useEffect(() => {
    if (!createOpen && !paying) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setCreateOpen(false);
        setPaying(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [createOpen, paying]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initial.invoices.filter((inv) => {
      if (statusFilter !== "all" && inv.status !== statusFilter) return false;
      if (q && !`${inv.invoiceNumber} ${inv.clientName} ${inv.projectName ?? ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [initial.invoices, statusFilter, query]);

  const clientProjects = useMemo(
    () => initial.projects.filter((p) => !clientId || !p.clientId || p.clientId === clientId),
    [initial.projects, clientId],
  );

  const clientMilestones = useMemo(
    () => initial.readyMilestones.filter((m) => !clientId || !m.clientId || m.clientId === clientId),
    [initial.readyMilestones, clientId],
  );

  const clientTime = useMemo(
    () => initial.unbilledTime.filter((t) => !clientId || !t.clientId || t.clientId === clientId),
    [initial.unbilledTime, clientId],
  );

  function openNewInvoice(presetClientId?: string, presetMilestoneId?: string) {
    const cid = presetClientId ?? initial.clients[0]?.id ?? "";
    const found = initial.clients.find((c) => c.id === cid);
    setClientId(cid);
    setProjectId("");
    setCurrency(found?.currency ?? "NGN");
    setIssueDate(todayIso());
    setDueDate(shiftIsoDate(todayIso(), 14));
    setTaxPct("7.5");
    setInvStatus("sent");
    setSelectedMilestones(presetMilestoneId ? [presetMilestoneId] : []);
    setSelectedTimeIds([]);
    setHourlyRate("");
    setLines(presetMilestoneId ? [] : [{ description: "", quantity: "1", unitPrice: "" }]);
    setError(null);
    setCreateOpen(true);
  }

  function openPayment(inv: InvoiceRow) {
    setPaying(inv);
    setPayAmount(minorToMajorInput(inv.balanceMinor || inv.totalMinor));
    setPayDate(todayIso());
    setPayMethod("bank_transfer");
    setPayRef("");
    setPayNote("");
    setError(null);
  }

  function toggleId(list: string[], id: string, setter: (v: string[]) => void) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  async function createInvoice(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!clientId) {
      setError("Pick a client first.");
      return;
    }
    const cleanLines = lines
      .filter((l) => l.description.trim())
      .map((l) => ({
        description: l.description.trim(),
        quantity: Number(l.quantity) || 1,
        unitPriceMinor: majorToMinor(l.unitPrice),
      }));
    if (cleanLines.length === 0 && selectedMilestones.length === 0 && selectedTimeIds.length === 0) {
      setError("Add at least one line item or select an approved milestone / time entry.");
      return;
    }
    const taxRateBps = Math.max(0, Math.min(5000, Math.round((Number(taxPct) || 0) * 100)));
    setBusy(true);
    try {
      await api("/erp/invoices", {
        method: "POST",
        body: JSON.stringify({
          clientId,
          projectId: projectId || null,
          currency,
          issueDate,
          dueDate,
          taxRateBps,
          status: invStatus,
          notes: notes.trim(),
          lines: cleanLines,
          milestoneIds: selectedMilestones,
          timeEntryIds: selectedTimeIds,
          hourlyRateMinor: hourlyRate.trim() ? majorToMinor(hourlyRate) : null,
        }),
      });
      setCreateOpen(false);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not create invoice.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitPayment(e: FormEvent) {
    e.preventDefault();
    if (!paying) return;
    setError(null);
    const amt = majorToMinor(payAmount);
    if (amt <= 0) {
      setError("Payment amount must be greater than 0.");
      return;
    }
    setBusy(true);
    try {
      await api(`/erp/invoices/${paying.id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amountMinor: amt,
          paidAt: payDate,
          method: payMethod,
          reference: payRef.trim(),
          note: payNote.trim(),
        }),
      });
      setPaying(null);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not record payment.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(id: string, status: "draft" | "sent" | "void") {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/invoices/${id}/status`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not update invoice status.");
      }
    } finally {
      setBusy(false);
    }
  }

  const s = initial.summary;

  return (
    <div className={ui.page}>
      <PageHeader
        title="Invoices"
        subtitle="Generate multi-currency invoices from signed-off milestones or billable timesheets, track receivables, and record payments."
        actions={
          <>
            <Link href="/finance" className={ui.secondaryButton}>
              P&amp;L &amp; rates
            </Link>
            <Link href="/expenses" className={ui.secondaryButton}>
              Expenses
            </Link>
            <button
              type="button"
              className={ui.primaryButton}
              disabled={initial.clients.length === 0}
              onClick={() => openNewInvoice()}
            >
              + New invoice
            </button>
          </>
        }
      />

      <section className={ui.metrics} aria-label="Accounts receivable summary">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Outstanding AR</span>
          <span className={ui.metricValue}>{formatCurrencyTotals(s.outstandingByCurrency)}</span>
          <span className={ui.metricNote}>Sent &amp; part-paid balances</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Collected cash</span>
          <span className={ui.metricValue}>{formatCurrencyTotals(s.collectedByCurrency)}</span>
          <span className={ui.metricNote}>Across {s.totalCount} invoices</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Overdue</span>
          <span className={`${ui.metricValue} ${s.overdueCount ? ui.warning : ""}`}>{s.overdueCount}</span>
          <span className={ui.metricNote}>Past due date</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Ready to bill</span>
          <span className={ui.metricValue}>{s.readyMilestonesCount}</span>
          <span className={ui.metricNote}>
            Approved milestones · {formatHours(s.unbilledHours)} unbilled
          </span>
        </div>
      </section>

      {/* One-click billable milestones strip */}
      {initial.readyMilestones.length > 0 ? (
        <section className={ui.card} aria-labelledby="ready-bill-heading">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="ready-bill-heading" className={ui.cardTitle}>
                Approved milestones ready to invoice ({initial.readyMilestones.length})
              </h2>
              <p className={styles.sectionSub}>Generate a client invoice directly from signed-off deliverables.</p>
            </div>
          </div>
          <div className={styles.itemList}>
            {initial.readyMilestones.slice(0, 6).map((m) => (
              <div key={m.id} className={styles.itemRow}>
                <div className={styles.itemLeft}>
                  <div className={styles.itemTitleRow}>
                    <strong>{m.title}</strong>
                    <span className={styles.badgeSuccess}>Approved</span>
                    <span className={styles.money}>{formatMoneyMinor(m.amountMinor, m.currency)}</span>
                  </div>
                  <span className={styles.mutedSmall}>
                    {m.projectName}
                    {m.clientName ? ` · ${m.clientName}` : " · Link client on project first"}
                  </span>
                </div>
                {m.clientId ? (
                  <button
                    type="button"
                    className={ui.primaryButton}
                    onClick={() => openNewInvoice(m.clientId ?? undefined, m.id)}
                  >
                    Invoice now
                  </button>
                ) : (
                  <Link href={`/projects/${m.projectId}`} className={ui.secondaryButton}>
                    Link client
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search invoice #, client, project…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className={styles.pills} role="tablist" aria-label="Filter by status">
            {(["all", "draft", "sent", "part_paid", "paid", "overdue", "void"] as const).map((st) => (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={statusFilter === st}
                className={`${styles.pill} ${statusFilter === st ? styles.pillActive : ""}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === "all" ? "All" : invoiceStatusLabel(st)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="inv-table-heading">
        <div className={ui.cardHeader}>
          <h2 id="inv-table-heading" className={ui.cardTitle}>
            Invoices ({filtered.length})
          </h2>
        </div>
        {filtered.length === 0 ? (
          <div className={styles.emptyBox}>
            {initial.clients.length === 0
              ? "Add a client first under Commercial → Clients, then generate your first invoice."
              : "No invoices match this filter yet."}
          </div>
        ) : (
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Invoice</th>
                <th scope="col">Client &amp; project</th>
                <th scope="col">Dates</th>
                <th scope="col">Total</th>
                <th scope="col">Balance</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => (
                <tr key={inv.id}>
                  <th scope="row" className={ui.rowTitle}>
                    <Link href={`/invoices/${inv.id}`}>{inv.invoiceNumber}</Link>
                  </th>
                  <td data-label="Client">
                    <Link href={`/clients/${inv.clientId}`}>{inv.clientName}</Link>
                    {inv.projectName ? <div className={styles.mutedSmall}>{inv.projectName}</div> : null}
                  </td>
                  <td data-label="Dates">
                    <div>{formatShortDate(inv.issueDate)}</div>
                    <div className={styles.mutedSmall}>Due {formatShortDate(inv.dueDate)}</div>
                  </td>
                  <td data-label="Total" className={styles.money}>
                    {formatMoneyMinor(inv.totalMinor, inv.currency)}
                  </td>
                  <td data-label="Balance" className={styles.money}>
                    {inv.balanceMinor > 0
                      ? formatMoneyMinor(inv.balanceMinor, inv.currency)
                      : "Settled"}
                  </td>
                  <td data-label="Status">
                    <span className={invBadge(inv.status)}>{invoiceStatusLabel(inv.status)}</span>
                  </td>
                  <td data-label="Actions">
                    <div className={styles.itemRight}>
                      <Link href={`/invoices/${inv.id}`} className={ui.secondaryButton}>
                        PDF / View
                      </Link>
                      {inv.status === "draft" ? (
                        <button
                          type="button"
                          className={ui.secondaryButton}
                          disabled={busy}
                          onClick={() => void setStatus(inv.id, "sent")}
                        >
                          Mark sent
                        </button>
                      ) : null}
                      {inv.status !== "paid" && inv.status !== "void" ? (
                        <button
                          type="button"
                          className={ui.primaryButton}
                          disabled={busy}
                          onClick={() => openPayment(inv)}
                        >
                          Record payment
                        </button>
                      ) : null}
                      {inv.paidMinor === 0 && inv.status !== "void" ? (
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          disabled={busy}
                          onClick={() => void setStatus(inv.id, "void")}
                        >
                          Void
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Create Invoice Modal */}
      {createOpen ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="New invoice"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <div className={styles.modal} style={{ maxWidth: 680 }}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>Create invoice</h2>
              <button type="button" className={ui.secondaryButton} onClick={() => setCreateOpen(false)}>
                Close
              </button>
            </div>
            <form className={styles.form} onSubmit={createInvoice}>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="inv-client">
                    Client *
                  </label>
                  <select
                    id="inv-client"
                    className={styles.select}
                    value={clientId}
                    onChange={(e) => {
                      const next = e.target.value;
                      setClientId(next);
                      const c = initial.clients.find((x) => x.id === next);
                      if (c) setCurrency(c.currency);
                    }}
                    required
                  >
                    {initial.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="inv-proj">
                    Project (optional)
                  </label>
                  <select
                    id="inv-proj"
                    className={styles.select}
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                  >
                    <option value="">— Any / multi-project —</option>
                    {clientProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="inv-issue">
                    Issue date *
                  </label>
                  <input
                    id="inv-issue"
                    type="date"
                    className={styles.input}
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="inv-due">
                    Due date *
                  </label>
                  <input
                    id="inv-due"
                    type="date"
                    className={styles.input}
                    min={issueDate}
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="inv-cur">
                    Currency
                  </label>
                  <select
                    id="inv-cur"
                    className={styles.select}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="inv-tax">
                    VAT / Tax (%) &amp; initial status
                  </label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      id="inv-tax"
                      type="number"
                      step="0.1"
                      min="0"
                      max="50"
                      className={styles.input}
                      style={{ flex: 1 }}
                      value={taxPct}
                      onChange={(e) => setTaxPct(e.target.value)}
                    />
                    <select
                      className={styles.select}
                      style={{ flex: 1 }}
                      value={invStatus}
                      onChange={(e) => setInvStatus(e.target.value as "draft" | "sent")}
                    >
                      <option value="sent">Send now</option>
                      <option value="draft">Save draft</option>
                    </select>
                  </div>
                </div>
              </div>

              {clientMilestones.length > 0 ? (
                <div className={styles.field}>
                  <span className={styles.label}>Pull in approved milestones</span>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {clientMilestones.map((m) => (
                      <label
                        key={m.id}
                        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13, gap: 8 }}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          <input
                            type="checkbox"
                            checked={selectedMilestones.includes(m.id)}
                            onChange={() => toggleId(selectedMilestones, m.id, setSelectedMilestones)}
                          />
                          {m.title} ({m.projectName})
                        </span>
                        <span className={styles.money}>{formatMoneyMinor(m.amountMinor, m.currency)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}

              {clientTime.length > 0 ? (
                <div className={styles.field}>
                  <span className={styles.label}>
                    Pull in approved billable timesheets ({clientTime.length} unbilled)
                  </span>
                  <div style={{ maxHeight: 130, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
                    {clientTime.slice(0, 20).map((t) => (
                      <label key={t.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                        <input
                          type="checkbox"
                          checked={selectedTimeIds.includes(t.id)}
                          onChange={() => toggleId(selectedTimeIds, t.id, setSelectedTimeIds)}
                        />
                        <span>
                          {formatShortDate(t.workDate)} · {t.memberName} · {t.projectName} ({formatHours(t.hours)})
                        </span>
                      </label>
                    ))}
                  </div>
                  {selectedTimeIds.length > 0 ? (
                    <input
                      className={styles.input}
                      placeholder="Override hourly rate (optional — defaults to Rate Card)"
                      value={hourlyRate}
                      onChange={(e) => setHourlyRate(e.target.value)}
                    />
                  ) : null}
                </div>
              ) : null}

              <div className={styles.field}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className={styles.label}>Manual line items</span>
                  <button
                    type="button"
                    className={ui.secondaryButton}
                    onClick={() => setLines([...lines, { description: "", quantity: "1", unitPrice: "" }])}
                  >
                    + Add line
                  </button>
                </div>
                {lines.map((ln, idx) => (
                  <div key={idx} style={{ display: "grid", gridTemplateColumns: "2fr 70px 120px auto", gap: 6 }}>
                    <input
                      className={styles.input}
                      placeholder="Deliverable or service description"
                      value={ln.description}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx] = { ...copy[idx], description: e.target.value };
                        setLines(copy);
                      }}
                    />
                    <input
                      className={styles.input}
                      type="number"
                      step="0.25"
                      min="0.25"
                      placeholder="Qty"
                      value={ln.quantity}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx] = { ...copy[idx], quantity: e.target.value };
                        setLines(copy);
                      }}
                    />
                    <input
                      className={styles.input}
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder={`Unit (${currency})`}
                      value={ln.unitPrice}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx] = { ...copy[idx], unitPrice: e.target.value };
                        setLines(copy);
                      }}
                    />
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="inv-notes">
                  Invoice notes / bank transfer instructions
                </label>
                <textarea
                  id="inv-notes"
                  className={styles.textarea}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {error ? <p className={styles.error}>{error}</p> : null}

              <div className={styles.formActions}>
                <button type="button" className={ui.secondaryButton} onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className={ui.primaryButton} disabled={busy}>
                  {busy ? "Generating…" : "Generate invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Record Payment Modal */}
      {paying ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label={`Record payment for ${paying.invoiceNumber}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPaying(null);
          }}
        >
          <div className={styles.modal}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>Record payment · {paying.invoiceNumber}</h2>
              <button type="button" className={ui.secondaryButton} onClick={() => setPaying(null)}>
                Close
              </button>
            </div>
            <form className={styles.form} onSubmit={submitPayment}>
              <p className={styles.mutedSmall} style={{ margin: 0 }}>
                {paying.clientName} · Outstanding balance:{" "}
                <strong>{formatMoneyMinor(paying.balanceMinor, paying.currency)}</strong>
              </p>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pay-amt">
                    Amount ({paying.currency}) *
                  </label>
                  <input
                    id="pay-amt"
                    type="number"
                    step="0.01"
                    min="0.01"
                    className={styles.input}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pay-date">
                    Date received *
                  </label>
                  <input
                    id="pay-date"
                    type="date"
                    className={styles.input}
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pay-method">
                    Method
                  </label>
                  <select
                    id="pay-method"
                    className={styles.select}
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pay-ref">
                    Reference / Tx ID
                  </label>
                  <input
                    id="pay-ref"
                    className={styles.input}
                    placeholder="NIP / Paystack / Stripe ref"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                  />
                </div>
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="pay-note">
                  Note (optional)
                </label>
                <input
                  id="pay-note"
                  className={styles.input}
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                />
              </div>
              {error ? <p className={styles.error}>{error}</p> : null}
              <div className={styles.formActions}>
                <button type="button" className={ui.secondaryButton} onClick={() => setPaying(null)}>
                  Cancel
                </button>
                <button type="submit" className={ui.primaryButton} disabled={busy}>
                  {busy ? "Saving…" : "Record payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
