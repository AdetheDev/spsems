"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  CLIENT_STATUSES,
  CURRENCIES,
  clientStatusLabel,
  formatCurrencyTotals,
  type ClientStatus,
  type ClientsListResponse,
  type CurrencyCode,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

function statusBadgeClass(status: ClientStatus): string {
  if (status === "active" || status === "retainer") return styles.badgeSuccess;
  if (status === "lead" || status === "paused") return styles.badgeWarning;
  return styles.badgeDanger;
}

export function ClientsWorkspace({ initial }: { initial: ClientsListResponse }) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [openCreate, setOpenCreate] = useState(false);

  // Create form state
  const [name, setName] = useState("");
  const [status, setStatus] = useState<ClientStatus>("active");
  const [currency, setCurrency] = useState<CurrencyCode>("NGN");
  const [billingEmail, setBillingEmail] = useState("");
  const [taxId, setTaxId] = useState("");
  const [billingAddress, setBillingAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [accountOwnerId, setAccountOwnerId] = useState(initial.members[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!openCreate) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpenCreate(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openCreate]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initial.clients.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (!q) return true;
      return `${c.name} ${c.slug} ${c.billingEmail ?? ""} ${c.accountOwnerName ?? ""}`.toLowerCase().includes(q);
    });
  }, [initial.clients, query, statusFilter]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Enter a client organization name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ id: string }>("/erp/clients", {
        body: {
          name: name.trim(),
          status,
          currency,
          billingEmail: billingEmail.trim() || null,
          taxId: taxId.trim() || null,
          billingAddress: billingAddress.trim(),
          notes: notes.trim(),
          accountOwnerId: accountOwnerId || null,
        },
      });
      setOpenCreate(false);
      setName("");
      setBillingEmail("");
      setTaxId("");
      setBillingAddress("");
      setNotes("");
      router.push(`/clients/${res.id}`);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't create client.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={ui.page}>
      <PageHeader
        title="Clients"
        subtitle="Client organizations, active retainers, linked projects, and contracted value."
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/deals" className={ui.secondaryButton}>
              Deals pipeline
            </Link>
            <button type="button" className={ui.primaryButton} onClick={() => setOpenCreate(true)}>
              + New client
            </button>
          </div>
        }
      />

      <section className={ui.metrics} aria-label="Client summary">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Total clients</span>
          <span className={ui.metricValue}>{initial.summary.total}</span>
          <span className={ui.metricNote}>{initial.summary.leads} leads in discovery</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Active accounts</span>
          <span className={ui.metricValue}>{initial.summary.active}</span>
          <span className={ui.metricNote}>{initial.summary.retainers} on monthly retainer</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Contracted value</span>
          <span className={`${ui.metricValue} ${styles.mono}`} style={{ fontSize: "1.28rem" }}>
            {formatCurrencyTotals(initial.summary.contractedByCurrency)}
          </span>
          <span className={ui.metricNote}>Active &amp; completed contracts</span>
        </div>
      </section>

      <div className={styles.toolbar}>
        <div className={styles.pills} role="tablist" aria-label="Filter clients by status">
          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === "all"}
            className={statusFilter === "all" ? styles.pillOn : styles.pill}
            onClick={() => setStatusFilter("all")}
          >
            All ({initial.clients.length})
          </button>
          {CLIENT_STATUSES.map((st) => (
            <button
              key={st.value}
              type="button"
              role="tab"
              aria-selected={statusFilter === st.value}
              className={statusFilter === st.value ? styles.pillOn : styles.pill}
              onClick={() => setStatusFilter(st.value)}
            >
              {st.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search clients, emails, owners…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search clients"
        />
      </div>

      <section className={`${ui.card} ${ui.tableCard}`} aria-label="Client directory">
        {visible.length === 0 ? (
          <div style={{ padding: 28, textAlign: "center" }}>
            <p className={ui.muted}>
              {initial.clients.length === 0
                ? "No clients added yet. Create your first client organization to link projects, deals, and contracts."
                : "No clients match that filter."}
            </p>
          </div>
        ) : (
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Client</th>
                <th scope="col">Status</th>
                <th scope="col">Account owner</th>
                <th scope="col">Projects</th>
                <th scope="col">Contracts</th>
                <th scope="col">Contracted value</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr key={c.id}>
                  <td data-label="Client">
                    <Link href={`/clients/${c.id}`} className={styles.link}>
                      {c.name}
                    </Link>
                    {c.billingEmail ? <div className={styles.muted}>{c.billingEmail}</div> : null}
                  </td>
                  <td data-label="Status">
                    <span className={statusBadgeClass(c.status)}>{clientStatusLabel(c.status)}</span>
                  </td>
                  <td data-label="Account owner" className={ui.muted}>
                    {c.accountOwnerName ?? "Unassigned"}
                  </td>
                  <td data-label="Projects" className={styles.mono}>
                    {c.projectCount}
                  </td>
                  <td data-label="Contracts" className={styles.mono}>
                    {c.activeContracts} active
                  </td>
                  <td data-label="Contracted value" className={styles.mono}>
                    {formatCurrencyTotals(c.contractedByCurrency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {openCreate ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="New client"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenCreate(false);
          }}
        >
          <form className={styles.modal} onSubmit={handleCreate}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>New client organization</h2>
              <button type="button" className={styles.miniBtn} onClick={() => setOpenCreate(false)}>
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
                <span>Organization name</span>
                <input
                  type="text"
                  required
                  maxLength={160}
                  placeholder="e.g. University of Lagos"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>

              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Status</span>
                  <select value={status} onChange={(e) => setStatus(e.target.value as ClientStatus)}>
                    {CLIENT_STATUSES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  <span>Billing currency</span>
                  <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Billing email</span>
                  <input
                    type="email"
                    placeholder="accounts@client.com"
                    value={billingEmail}
                    onChange={(e) => setBillingEmail(e.target.value)}
                  />
                </label>

                <label className={styles.field}>
                  <span>Account owner</span>
                  <select value={accountOwnerId} onChange={(e) => setAccountOwnerId(e.target.value)}>
                    <option value="">Unassigned</option>
                    {initial.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Tax / VAT ID (optional)</span>
                  <input type="text" maxLength={80} value={taxId} onChange={(e) => setTaxId(e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span>Billing address (optional)</span>
                  <input
                    type="text"
                    maxLength={500}
                    value={billingAddress}
                    onChange={(e) => setBillingAddress(e.target.value)}
                  />
                </label>
              </div>

              <label className={styles.field}>
                <span>Commercial notes</span>
                <textarea
                  maxLength={2000}
                  placeholder="Payment terms, procurement contacts, renewal cadence…"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
            </div>
            <div className={styles.modalFoot}>
              <button type="button" className={styles.miniBtn} onClick={() => setOpenCreate(false)}>
                Cancel
              </button>
              <button type="submit" className={styles.miniPrimary} disabled={busy}>
                {busy ? "Creating…" : "Create client"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
