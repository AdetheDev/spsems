"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  expenseCategoryLabel,
  formatCurrencyTotals,
  formatMoneyMinor,
  formatShortDate,
  majorToMinor,
  type CurrencyCode,
  type ExpenseCategory,
  type ExpensesListResponse,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ExpensesWorkspace({ initial }: { initial: ExpensesListResponse }) {
  const router = useRouter();
  const [catFilter, setCatFilter] = useState("all");
  const [projFilter, setProjFilter] = useState("");
  const [openModal, setOpenModal] = useState(false);

  const [projectId, setProjectId] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("cloud_hosting");
  const [vendor, setVendor] = useState("");
  const [description, setDescription] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [amountInput, setAmountInput] = useState("");
  const [incurredOn, setIncurredOn] = useState(todayIso());
  const [recurringMonthly, setRecurringMonthly] = useState(true);
  const [billableToClient, setBillableToClient] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!openModal) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpenModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openModal]);

  const filtered = useMemo(() => {
    return initial.expenses.filter((e) => {
      if (catFilter !== "all" && e.category !== catFilter) return false;
      if (projFilter && (e.projectId ?? "__overhead__") !== projFilter) return false;
      return true;
    });
  }, [initial.expenses, catFilter, projFilter]);

  async function saveExpense(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const minor = majorToMinor(amountInput);
    if (minor <= 0) {
      setError("Amount must be greater than 0.");
      return;
    }
    setBusy(true);
    try {
      await api("/erp/expenses", {
        method: "POST",
        body: JSON.stringify({
          projectId: projectId || null,
          category,
          vendor: vendor.trim(),
          description: description.trim(),
          currency,
          amountMinor: minor,
          incurredOn,
          recurringMonthly,
          billableToClient,
        }),
      });
      setOpenModal(false);
      setVendor("");
      setDescription("");
      setAmountInput("");
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not record expense.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function removeExpense(id: string) {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/expenses/${id}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not delete expense.");
      }
    } finally {
      setBusy(false);
    }
  }

  const s = initial.summary;

  return (
    <div className={ui.page}>
      <PageHeader
        title="Expenses & cloud spend"
        subtitle="Track Vercel, Supabase, AI APIs, domains, contractors, and software seats per project or company overhead."
        actions={
          <>
            <Link href="/finance" className={ui.secondaryButton}>
              P&amp;L &amp; rates
            </Link>
            <button
              type="button"
              className={ui.primaryButton}
              onClick={() => {
                setError(null);
                setOpenModal(true);
              }}
            >
              + Record expense
            </button>
          </>
        }
      />

      <section className={ui.metrics} aria-label="Expense summary">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Total recorded spend</span>
          <span className={ui.metricValue}>{formatCurrencyTotals(s.totalByCurrency)}</span>
          <span className={ui.metricNote}>{s.count} expense entries</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Recurring monthly burn</span>
          <span className={ui.metricValue}>{formatCurrencyTotals(s.recurringMonthlyByCurrency)}</span>
          <span className={ui.metricNote}>Hosting, DB, SaaS seats</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Pass-through billable</span>
          <span className={ui.metricValue}>{formatCurrencyTotals(s.billableByCurrency)}</span>
          <span className={ui.metricNote}>Reimbursable by clients</span>
        </div>
      </section>

      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.pills} role="tablist" aria-label="Category filter">
            <button
              type="button"
              role="tab"
              aria-selected={catFilter === "all"}
              className={`${styles.pill} ${catFilter === "all" ? styles.pillActive : ""}`}
              onClick={() => setCatFilter("all")}
            >
              All
            </button>
            {EXPENSE_CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                role="tab"
                aria-selected={catFilter === c.value}
                className={`${styles.pill} ${catFilter === c.value ? styles.pillActive : ""}`}
                onClick={() => setCatFilter(c.value)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.toolbarRight}>
          <select
            className={styles.inlineSelect}
            aria-label="Filter by project"
            value={projFilter}
            onChange={(e) => setProjFilter(e.target.value)}
          >
            <option value="">All projects &amp; overhead</option>
            <option value="__overhead__">Company overhead</option>
            {initial.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="exp-table-heading">
        <div className={ui.cardHeader}>
          <h2 id="exp-table-heading" className={ui.cardTitle}>
            Expenses ({filtered.length})
          </h2>
        </div>
        {filtered.length === 0 ? (
          <div className={styles.emptyBox}>
            No expenses logged yet. Track hosting, database, AI APIs, or vendor costs so Project P&amp;L stays accurate.
          </div>
        ) : (
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Vendor &amp; details</th>
                <th scope="col">Category</th>
                <th scope="col">Project</th>
                <th scope="col">Amount</th>
                {initial.canDelete ? <th scope="col">Action</th> : null}
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id}>
                  <td data-label="Date">{formatShortDate(e.incurredOn)}</td>
                  <th scope="row" className={ui.rowTitle}>
                    {e.vendor}
                    <div className={styles.mutedSmall}>
                      {e.description || "—"}
                      {e.recurringMonthly ? " · Monthly" : ""}
                      {e.billableToClient ? " · Billable" : ""}
                    </div>
                  </th>
                  <td data-label="Category">
                    <span className={styles.badge}>{expenseCategoryLabel(e.category)}</span>
                  </td>
                  <td data-label="Project">
                    {e.projectId ? (
                      <Link href={`/projects/${e.projectId}`}>{e.projectName}</Link>
                    ) : (
                      <span className={styles.mutedSmall}>Company overhead</span>
                    )}
                  </td>
                  <td data-label="Amount" className={styles.money}>
                    {formatMoneyMinor(e.amountMinor, e.currency)}
                  </td>
                  {initial.canDelete ? (
                    <td data-label="Action">
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        disabled={busy}
                        onClick={() => void removeExpense(e.id)}
                      >
                        Delete
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {openModal ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Record expense"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenModal(false);
          }}
        >
          <div className={styles.modal}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>Record expense</h2>
              <button type="button" className={ui.secondaryButton} onClick={() => setOpenModal(false)}>
                Close
              </button>
            </div>
            <form className={styles.form} onSubmit={saveExpense}>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ex-vendor">
                    Vendor *
                  </label>
                  <input
                    id="ex-vendor"
                    className={styles.input}
                    placeholder="Vercel, Supabase, OpenAI, Cloudflare…"
                    value={vendor}
                    onChange={(e) => setVendor(e.target.value)}
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ex-cat">
                    Category
                  </label>
                  <select
                    id="ex-cat"
                    className={styles.select}
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ex-proj">
                    Project (leave blank for overhead)
                  </label>
                  <select
                    id="ex-proj"
                    className={styles.select}
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                  >
                    <option value="">Company overhead</option>
                    {initial.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ex-date">
                    Date *
                  </label>
                  <input
                    id="ex-date"
                    type="date"
                    className={styles.input}
                    value={incurredOn}
                    onChange={(e) => setIncurredOn(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="ex-cur">
                    Currency
                  </label>
                  <select
                    id="ex-cur"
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
                  <label className={styles.label} htmlFor="ex-amt">
                    Amount ({currency}) *
                  </label>
                  <input
                    id="ex-amt"
                    type="number"
                    step="0.01"
                    min="0.01"
                    className={styles.input}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="ex-desc">
                  Description
                </label>
                <input
                  id="ex-desc"
                  className={styles.input}
                  placeholder="Pro plan seat, production database compute…"
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 13 }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <input
                    type="checkbox"
                    checked={recurringMonthly}
                    onChange={(e) => setRecurringMonthly(e.target.checked)}
                  />
                  Recurring monthly
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <input
                    type="checkbox"
                    checked={billableToClient}
                    onChange={(e) => setBillableToClient(e.target.checked)}
                  />
                  Billable pass-through to client
                </label>
              </div>

              {error ? <p className={styles.error}>{error}</p> : null}

              <div className={styles.formActions}>
                <button type="button" className={ui.secondaryButton} onClick={() => setOpenModal(false)}>
                  Cancel
                </button>
                <button type="submit" className={ui.primaryButton} disabled={busy}>
                  {busy ? "Saving…" : "Save expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
