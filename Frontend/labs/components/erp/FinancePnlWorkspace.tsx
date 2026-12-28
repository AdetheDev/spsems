"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  CURRENCIES,
  formatCurrencyTotals,
  formatHours,
  formatMoneyMinor,
  formatShortDate,
  majorToMinor,
  type CurrencyCode,
  type FinancePnlResponse,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function FinancePnlWorkspace({ initial }: { initial: FinancePnlResponse }) {
  const router = useRouter();
  const [payrollMonth, setPayrollMonth] = useState(currentMonth());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Rate card form
  const [memberId, setMemberId] = useState("");
  const [roleLabel, setRoleLabel] = useState("developer");
  const [currency, setCurrency] = useState<CurrencyCode>("NGN");
  const [internalCost, setInternalCost] = useState("");
  const [billableRate, setBillableRate] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(todayIso());

  async function saveRateCard(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api("/erp/rate-cards", {
        method: "POST",
        body: JSON.stringify({
          memberId: memberId || null,
          roleLabel: memberId ? "" : roleLabel.trim(),
          currency,
          internalCostHourlyMinor: majorToMinor(internalCost),
          defaultBillableHourlyMinor: majorToMinor(billableRate),
          effectiveFrom,
        }),
      });
      setInternalCost("");
      setBillableRate("");
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not save rate card.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function removeRateCard(id: string) {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/rate-cards/${id}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not remove rate card.");
      }
    } finally {
      setBusy(false);
    }
  }

  const s = initial.summary;

  return (
    <div className={ui.page}>
      <PageHeader
        title="Project P&L & rate cards"
        subtitle="Real-time margin per project combining contracted revenue, approved delivery hours × internal rate cards, and direct cloud spend."
        actions={
          <>
            <Link href="/invoices" className={ui.secondaryButton}>
              Invoices
            </Link>
            <Link href="/expenses" className={ui.secondaryButton}>
              Expenses
            </Link>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <input
                type="month"
                aria-label="Payroll export month"
                className={styles.inlineSelect}
                value={payrollMonth}
                onChange={(e) => setPayrollMonth(e.target.value)}
              />
              <a
                href={`/api/erp/finance/payroll.csv?month=${encodeURIComponent(payrollMonth)}`}
                className={ui.primaryButton}
              >
                Export payroll CSV
              </a>
            </div>
          </>
        }
      />

      <section className={ui.metrics} aria-label="Portfolio finance summary">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Invoiced revenue</span>
          <span className={ui.metricValue}>{formatCurrencyTotals(s.invoicedByCurrency)}</span>
          <span className={ui.metricNote}>Collected {formatCurrencyTotals(s.collectedByCurrency)}</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Direct delivery cost</span>
          <span className={ui.metricValue}>{formatCurrencyTotals(s.deliveryCostByCurrency)}</span>
          <span className={ui.metricNote}>Labor + direct project cloud spend</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Company overhead</span>
          <span className={ui.metricValue}>{formatCurrencyTotals(s.overheadByCurrency)}</span>
          <span className={ui.metricNote}>Unallocated SaaS &amp; ops</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Approved effort</span>
          <span className={ui.metricValue}>{formatHours(s.totalApprovedHours)}</span>
          <span className={ui.metricNote}>Across all projects</span>
        </div>
      </section>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {/* Project P&L Table */}
      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="pnl-heading">
        <div className={ui.cardHeader}>
          <h2 id="pnl-heading" className={ui.cardTitle}>
            Project profitability ({initial.rows.length})
          </h2>
        </div>
        <table className={ui.table}>
          <thead>
            <tr>
              <th scope="col">Project &amp; client</th>
              <th scope="col">Contracted</th>
              <th scope="col">Invoiced / Paid</th>
              <th scope="col">Labor cost</th>
              <th scope="col">Cloud &amp; direct</th>
              <th scope="col">Gross profit</th>
              <th scope="col">Margin</th>
            </tr>
          </thead>
          <tbody>
            {initial.rows.map((r) => (
              <tr key={r.projectId}>
                <th scope="row" className={ui.rowTitle}>
                  <Link href={`/projects/${r.projectId}`}>{r.projectName}</Link>
                  <div className={styles.mutedSmall}>
                    {r.clientName} · {formatHours(r.approvedHours)} approved
                    {r.budgetBurnPct !== null ? ` · ${r.budgetBurnPct}% burn` : ""}
                  </div>
                </th>
                <td data-label="Contracted" className={styles.money}>
                  {formatMoneyMinor(r.contractedMinor, r.currency)}
                </td>
                <td data-label="Invoiced" className={styles.money}>
                  <div>{formatMoneyMinor(r.invoicedMinor, r.currency)}</div>
                  <div className={styles.mutedSmall}>
                    Paid {formatMoneyMinor(r.collectedMinor, r.currency)}
                  </div>
                </td>
                <td data-label="Labor cost" className={styles.money}>
                  {formatMoneyMinor(r.laborCostMinor, r.currency)}
                </td>
                <td data-label="Direct spend" className={styles.money}>
                  {formatMoneyMinor(r.directExpensesMinor, r.currency)}
                </td>
                <td data-label="Gross profit" className={styles.money}>
                  {formatMoneyMinor(r.grossProfitMinor, r.currency)}
                </td>
                <td data-label="Margin">
                  {r.marginPct === null ? (
                    <span className={styles.badge}>—</span>
                  ) : (
                    <span
                      className={
                        r.marginPct >= 40
                          ? styles.badgeSuccess
                          : r.marginPct >= 15
                            ? styles.badgeWarning
                            : styles.badgeDanger
                      }
                    >
                      {r.marginPct}%
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Rate Cards (Strictly Owner & Finance) */}
      <section className={ui.card} aria-labelledby="rates-heading">
        <div className={styles.sectionHead}>
          <div>
            <h2 id="rates-heading" className={ui.cardTitle}>
              Hourly rate cards ({initial.rateCards.length})
            </h2>
            <p className={styles.sectionSub}>
              Internal hourly cost drives Project P&amp;L &amp; payroll exports; billable rate pre-fills T&amp;M invoices. Hidden from Developers and Admins.
            </p>
          </div>
        </div>

        <form className={styles.inlineForm} onSubmit={saveRateCard}>
          <div className={styles.field} style={{ minWidth: 170 }}>
            <label className={styles.label} htmlFor="rc-member">
              Teammate (or role default)
            </label>
            <select
              id="rc-member"
              className={styles.inlineSelect}
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
            >
              <option value="">Role default…</option>
              {initial.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.role})
                </option>
              ))}
            </select>
          </div>
          {!memberId ? (
            <div className={styles.field} style={{ minWidth: 120 }}>
              <label className={styles.label} htmlFor="rc-role">
                Role
              </label>
              <select
                id="rc-role"
                className={styles.inlineSelect}
                value={roleLabel}
                onChange={(e) => setRoleLabel(e.target.value)}
              >
                <option value="developer">Developer</option>
                <option value="admin">Admin</option>
                <option value="finance">Finance</option>
                <option value="owner">Owner</option>
              </select>
            </div>
          ) : null}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="rc-cur">
              Currency
            </label>
            <select
              id="rc-cur"
              className={styles.inlineSelect}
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
          <div className={styles.field} style={{ width: 130 }}>
            <label className={styles.label} htmlFor="rc-cost">
              Cost / hr
            </label>
            <input
              id="rc-cost"
              type="number"
              step="0.01"
              min="0"
              className={styles.input}
              placeholder="e.g. 8500"
              value={internalCost}
              onChange={(e) => setInternalCost(e.target.value)}
              required
            />
          </div>
          <div className={styles.field} style={{ width: 130 }}>
            <label className={styles.label} htmlFor="rc-bill">
              Billable / hr
            </label>
            <input
              id="rc-bill"
              type="number"
              step="0.01"
              min="0"
              className={styles.input}
              placeholder="e.g. 25000"
              value={billableRate}
              onChange={(e) => setBillableRate(e.target.value)}
              required
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="rc-eff">
              Effective from
            </label>
            <input
              id="rc-eff"
              type="date"
              className={styles.input}
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              required
            />
          </div>
          <button type="submit" className={ui.primaryButton} disabled={busy}>
            {busy ? "Saving…" : "+ Add rate"}
          </button>
        </form>

        {initial.rateCards.length > 0 ? (
          <div className={styles.itemList}>
            {initial.rateCards.map((rc) => (
              <div key={rc.id} className={styles.itemRow}>
                <div className={styles.itemLeft}>
                  <div className={styles.itemTitleRow}>
                    <strong>{rc.memberName ?? `Default: ${rc.roleLabel}`}</strong>
                    <span className={styles.badge}>{rc.currency}</span>
                    <span className={styles.mutedSmall}>
                      Effective {formatShortDate(rc.effectiveFrom)}
                    </span>
                  </div>
                  <span className={styles.mutedSmall}>
                    Internal cost: <strong>{formatMoneyMinor(rc.internalCostHourlyMinor, rc.currency)}/hr</strong>
                    {" · "}Billable: <strong>{formatMoneyMinor(rc.defaultBillableHourlyMinor, rc.currency)}/hr</strong>
                  </span>
                </div>
                <button
                  type="button"
                  className={styles.dangerBtn}
                  disabled={busy}
                  onClick={() => void removeRateCard(rc.id)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className={styles.emptyBox}>
            No rate cards configured yet. Add role defaults or teammate rates above to compute project labor costs.
          </div>
        )}
      </section>
    </div>
  );
}
