"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  formatMoneyMinor,
  formatShortDate,
  invoiceStatusLabel,
  paymentMethodLabel,
  type InvoiceDetailResponse,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

export function InvoicePrintView({ initial }: { initial: InvoiceDetailResponse }) {
  const router = useRouter();
  const inv = initial.invoice;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reversePayment(paymentId: string) {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/payments/${paymentId}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not reverse payment.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={ui.page}>
      <div className={styles.noPrint}>
        <PageHeader
          title={`Invoice ${inv.invoiceNumber}`}
          subtitle={`${inv.clientName} · ${invoiceStatusLabel(inv.status)}`}
          breadcrumb={[{ href: "/invoices", label: "Invoices" }]}
          actions={
            <>
              <Link href="/invoices" className={ui.secondaryButton}>
                Back to invoices
              </Link>
              <button
                type="button"
                className={ui.primaryButton}
                onClick={() => window.print()}
              >
                Print / Save PDF
              </button>
            </>
          }
        />
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <article className={`${ui.card} ${styles.invoiceSheet}`}>
        <div className={styles.invSheetHead}>
          <div>
            <div className={styles.invBrand}>LEGEND LABS</div>
            <p className={styles.mutedSmall} style={{ margin: "4px 0 0" }}>
              Software Solutions &amp; Engineering
            </p>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className={styles.invNumber}>{inv.invoiceNumber}</div>
            <div className={styles.mutedSmall}>
              Issued {formatShortDate(inv.issueDate)} · Due {formatShortDate(inv.dueDate)}
            </div>
            <div style={{ marginTop: 6 }}>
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
            </div>
          </div>
        </div>

        <div className={styles.invPartyRow}>
          <div>
            <div className={styles.label}>Billed to</div>
            <strong style={{ fontSize: 15 }}>{inv.clientName}</strong>
            {inv.clientBillingEmail ? (
              <div className={styles.mutedSmall}>{inv.clientBillingEmail}</div>
            ) : null}
            {inv.clientBillingAddress ? (
              <div className={styles.mutedSmall} style={{ whiteSpace: "pre-line", marginTop: 4 }}>
                {inv.clientBillingAddress}
              </div>
            ) : null}
            {inv.clientTaxId ? (
              <div className={styles.mutedSmall}>Tax ID: {inv.clientTaxId}</div>
            ) : null}
          </div>
          <div style={{ textAlign: "right" }}>
            {inv.projectName ? (
              <>
                <div className={styles.label}>Project</div>
                <strong>{inv.projectName}</strong>
              </>
            ) : null}
            <div className={styles.label} style={{ marginTop: 10 }}>
              Balance due
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
              {formatMoneyMinor(inv.balanceMinor, inv.currency)}
            </div>
          </div>
        </div>

        <table className={ui.table} style={{ marginTop: 18 }}>
          <thead>
            <tr>
              <th scope="col">Description</th>
              <th scope="col" style={{ textAlign: "right" }}>
                Qty
              </th>
              <th scope="col" style={{ textAlign: "right" }}>
                Unit price
              </th>
              <th scope="col" style={{ textAlign: "right" }}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {inv.lines.map((ln) => (
              <tr key={ln.id}>
                <th scope="row" className={ui.rowTitle}>
                  {ln.description}
                </th>
                <td style={{ textAlign: "right" }} className={styles.money}>
                  {ln.quantity}
                </td>
                <td style={{ textAlign: "right" }} className={styles.money}>
                  {formatMoneyMinor(ln.unitPriceMinor, inv.currency)}
                </td>
                <td style={{ textAlign: "right" }} className={styles.money}>
                  {formatMoneyMinor(ln.amountMinor, inv.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className={styles.invTotals}>
          <div className={styles.invTotalRow}>
            <span>Subtotal</span>
            <span className={styles.money}>{formatMoneyMinor(inv.subtotalMinor, inv.currency)}</span>
          </div>
          {inv.taxMinor > 0 ? (
            <div className={styles.invTotalRow}>
              <span>Tax ({(inv.taxRateBps / 100).toFixed(2)}%)</span>
              <span className={styles.money}>{formatMoneyMinor(inv.taxMinor, inv.currency)}</span>
            </div>
          ) : null}
          <div className={`${styles.invTotalRow} ${styles.invGrandTotal}`}>
            <span>Total</span>
            <span className={styles.money}>{formatMoneyMinor(inv.totalMinor, inv.currency)}</span>
          </div>
          <div className={styles.invTotalRow}>
            <span>Paid</span>
            <span className={styles.money}>{formatMoneyMinor(inv.paidMinor, inv.currency)}</span>
          </div>
          <div className={styles.invTotalRow}>
            <strong>Balance due</strong>
            <strong className={styles.money}>{formatMoneyMinor(inv.balanceMinor, inv.currency)}</strong>
          </div>
        </div>

        {inv.notes ? (
          <div style={{ marginTop: 22, paddingTop: 14, borderTop: "1px solid var(--color-border)" }}>
            <div className={styles.label}>Notes &amp; payment instructions</div>
            <p className={styles.mutedSmall} style={{ whiteSpace: "pre-line", marginTop: 6 }}>
              {inv.notes}
            </p>
          </div>
        ) : null}
      </article>

      {inv.payments.length > 0 ? (
        <section className={`${ui.card} ${ui.tableCard} ${styles.noPrint}`} aria-labelledby="pay-hist-heading">
          <div className={ui.cardHeader}>
            <h2 id="pay-hist-heading" className={ui.cardTitle}>
              Payment history ({inv.payments.length})
            </h2>
          </div>
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Method</th>
                <th scope="col">Reference</th>
                <th scope="col">Amount</th>
                {initial.isOwner ? <th scope="col">Action</th> : null}
              </tr>
            </thead>
            <tbody>
              {inv.payments.map((p) => (
                <tr key={p.id}>
                  <td>{formatShortDate(p.paidAt)}</td>
                  <td>{paymentMethodLabel(p.method)}</td>
                  <td>
                    {p.reference || "—"}
                    {p.note ? <div className={styles.mutedSmall}>{p.note}</div> : null}
                  </td>
                  <td className={styles.money}>{formatMoneyMinor(p.amountMinor, inv.currency)}</td>
                  {initial.isOwner ? (
                    <td>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        disabled={busy}
                        onClick={() => void reversePayment(p.id)}
                      >
                        Reverse
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
}
