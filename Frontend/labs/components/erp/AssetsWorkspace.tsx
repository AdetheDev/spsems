"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  ASSET_KINDS,
  BILLING_CYCLES,
  CURRENCIES,
  assetKindLabel,
  formatCurrencyTotals,
  formatMoneyMinor,
  formatShortDate,
  majorToMinor,
  minorToMajorInput,
  type AssetKind,
  type AssetRow,
  type AssetStatus,
  type AssetsListResponse,
  type BillingCycle,
  type CurrencyCode,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

function renewBadge(a: AssetRow): { cls: string; text: string } {
  if (!a.renewalDate) return { cls: styles.badge, text: "No renewal" };
  if (a.renewalState === "expired") return { cls: styles.badgeDanger, text: `Expired · ${formatShortDate(a.renewalDate)}` };
  if (a.renewalState === "soon") {
    return { cls: styles.badgeWarning, text: `${a.daysUntilRenewal}d left · ${formatShortDate(a.renewalDate)}` };
  }
  return { cls: styles.badgeSuccess, text: formatShortDate(a.renewalDate) };
}

export function AssetsWorkspace({ initial }: { initial: AssetsListResponse }) {
  const router = useRouter();
  const [kindFilter, setKindFilter] = useState("all");
  const [onlySoon, setOnlySoon] = useState(false);
  const [openModal, setOpenModal] = useState(false);
  const [editing, setEditing] = useState<AssetRow | null>(null);

  const [kind, setKind] = useState<AssetKind>("software_seat");
  const [name, setName] = useState("");
  const [vendor, setVendor] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [memberId, setMemberId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [costInput, setCostInput] = useState("");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [renewalDate, setRenewalDate] = useState("");
  const [status, setStatus] = useState<AssetStatus>("active");
  const [notes, setNotes] = useState("");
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
    return initial.assets.filter((a) => {
      if (kindFilter !== "all" && a.kind !== kindFilter) return false;
      if (onlySoon && a.renewalState !== "soon" && a.renewalState !== "expired") return false;
      return true;
    });
  }, [initial.assets, kindFilter, onlySoon]);

  function openNew() {
    setEditing(null);
    setKind("software_seat");
    setName("");
    setVendor("");
    setIdentifier("");
    setMemberId("");
    setProjectId("");
    setCurrency("USD");
    setCostInput("");
    setBillingCycle("monthly");
    setRenewalDate("");
    setStatus("active");
    setNotes("");
    setError(null);
    setOpenModal(true);
  }

  function openEdit(a: AssetRow) {
    setEditing(a);
    setKind(a.kind);
    setName(a.name);
    setVendor(a.vendor);
    setIdentifier(a.identifier);
    setMemberId(a.assignedMemberId ?? "");
    setProjectId(a.projectId ?? "");
    setCurrency(a.currency);
    setCostInput(a.costMinor ? minorToMajorInput(a.costMinor) : "");
    setBillingCycle(a.billingCycle);
    setRenewalDate(a.renewalDate ?? "");
    setStatus(a.status);
    setNotes(a.notes);
    setError(null);
    setOpenModal(true);
  }

  async function saveAsset(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const payload = {
        kind,
        name: name.trim(),
        vendor: vendor.trim(),
        identifier: identifier.trim(),
        assignedMemberId: memberId || null,
        projectId: projectId || null,
        currency,
        costMinor: costInput.trim() ? majorToMinor(costInput) : 0,
        billingCycle,
        renewalDate: renewalDate || null,
        status,
        notes: notes.trim(),
      };
      if (editing) {
        await api(`/erp/assets/${editing.id}`, { method: "POST", body: JSON.stringify(payload) });
      } else {
        await api("/erp/assets", { method: "POST", body: JSON.stringify(payload) });
      }
      setOpenModal(false);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not save asset.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function removeAsset(id: string) {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/assets/${id}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not delete asset.");
      }
    } finally {
      setBusy(false);
    }
  }

  const s = initial.summary;

  return (
    <div className={ui.page}>
      <PageHeader
        title="Assets, licenses & renewals"
        subtitle="Track company laptops, SaaS seats, client domains, SSL certificates, and API keys with 30-day renewal visibility."
        actions={
          <>
            <Link href="/offboarding" className={ui.secondaryButton}>
              Offboarding runbook
            </Link>
            <button type="button" className={ui.primaryButton} onClick={openNew}>
              + Add asset / license
            </button>
          </>
        }
      />

      <section className={ui.metrics} aria-label="Asset summary">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Active assets</span>
          <span className={ui.metricValue}>{s.active}</span>
          <span className={ui.metricNote}>{s.total} total registered</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Renewing in 30d</span>
          <span className={`${ui.metricValue} ${s.expiringSoon ? ui.warning : ""}`}>{s.expiringSoon}</span>
          <span className={ui.metricNote}>Upcoming renewals</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Expired</span>
          <span className={`${ui.metricValue} ${s.expired ? ui.warning : ""}`}>{s.expired}</span>
          <span className={ui.metricNote}>Needs immediate renewal</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Monthly seat burn</span>
          <span className={ui.metricValue}>{formatCurrencyTotals(s.monthlyEquivalentByCurrency)}</span>
          <span className={ui.metricNote}>Monthly + annualized / 12</span>
        </div>
      </section>

      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.pills} role="tablist" aria-label="Filter by asset kind">
            <button
              type="button"
              role="tab"
              aria-selected={kindFilter === "all"}
              className={`${styles.pill} ${kindFilter === "all" ? styles.pillActive : ""}`}
              onClick={() => setKindFilter("all")}
            >
              All
            </button>
            {ASSET_KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                role="tab"
                aria-selected={kindFilter === k.value}
                className={`${styles.pill} ${kindFilter === k.value ? styles.pillActive : ""}`}
                onClick={() => setKindFilter(k.value)}
              >
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.toolbarRight}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={onlySoon}
              onChange={(e) => setOnlySoon(e.target.checked)}
            />
            Renewals due / expired only
          </label>
        </div>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="assets-heading">
        <div className={ui.cardHeader}>
          <h2 id="assets-heading" className={ui.cardTitle}>
            Register ({filtered.length})
          </h2>
        </div>
        {filtered.length === 0 ? (
          <div className={styles.emptyBox}>
            No assets or licenses recorded yet. Track laptops, GitHub/Vercel/Figma seats, and domains here so offboarding automatically reclaims them.
          </div>
        ) : (
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Asset / License</th>
                <th scope="col">Type</th>
                <th scope="col">Assigned to</th>
                <th scope="col">Cost</th>
                <th scope="col">Renewal</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => {
                const ren = renewBadge(a);
                return (
                  <tr key={a.id}>
                    <th scope="row" className={ui.rowTitle}>
                      {a.name}
                      <div className={styles.mutedSmall}>
                        {a.vendor || "—"}
                        {a.identifier ? ` · ${a.identifier}` : ""}
                      </div>
                    </th>
                    <td data-label="Type">
                      <span className={styles.badge}>{assetKindLabel(a.kind)}</span>
                    </td>
                    <td data-label="Assigned to">
                      <div>{a.assignedMemberName ?? "Unassigned"}</div>
                      {a.projectName ? <div className={styles.mutedSmall}>{a.projectName}</div> : null}
                    </td>
                    <td data-label="Cost" className={styles.money}>
                      {a.costMinor > 0
                        ? `${formatMoneyMinor(a.costMinor, a.currency)} / ${a.billingCycle === "monthly" ? "mo" : a.billingCycle === "annual" ? "yr" : "1x"}`
                        : "—"}
                    </td>
                    <td data-label="Renewal">
                      <span className={ren.cls}>{ren.text}</span>
                    </td>
                    <td data-label="Status">
                      <span
                        className={
                          a.status === "active"
                            ? styles.badgeSuccess
                            : a.status === "reclaimed"
                              ? styles.badgeWarning
                              : styles.badge
                        }
                      >
                        {a.status}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <div className={styles.itemRight}>
                        <button type="button" className={ui.secondaryButton} onClick={() => openEdit(a)}>
                          Edit
                        </button>
                        {initial.canDelete ? (
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            disabled={busy}
                            onClick={() => void removeAsset(a.id)}
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {openModal ? (
        <div
          className={styles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label={editing ? "Edit asset" : "Add asset"}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenModal(false);
          }}
        >
          <div className={styles.modal}>
            <div className={styles.modalHead}>
              <h2 className={styles.modalTitle}>{editing ? "Edit asset / license" : "Add asset / license"}</h2>
              <button type="button" className={ui.secondaryButton} onClick={() => setOpenModal(false)}>
                Close
              </button>
            </div>
            <form className={styles.form} onSubmit={saveAsset}>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="as-name">
                    Name *
                  </label>
                  <input
                    id="as-name"
                    className={styles.input}
                    placeholder="MacBook Pro M3, Figma Seat, spsems.com…"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="as-kind">
                    Type
                  </label>
                  <select
                    id="as-kind"
                    className={styles.select}
                    value={kind}
                    onChange={(e) => setKind(e.target.value as AssetKind)}
                  >
                    {ASSET_KINDS.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="as-vendor">
                    Vendor
                  </label>
                  <input
                    id="as-vendor"
                    className={styles.input}
                    placeholder="Apple, GitHub, Cloudflare, Vercel…"
                    value={vendor}
                    onChange={(e) => setVendor(e.target.value)}
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="as-ident">
                    Serial / Account ID
                  </label>
                  <input
                    id="as-ident"
                    className={styles.input}
                    placeholder="Serial number or seat email"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="as-member">
                    Assigned teammate
                  </label>
                  <select
                    id="as-member"
                    className={styles.select}
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                  >
                    <option value="">Unassigned / Shared</option>
                    {initial.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="as-proj">
                    Linked project
                  </label>
                  <select
                    id="as-proj"
                    className={styles.select}
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                  >
                    <option value="">Company-wide</option>
                    {initial.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="as-cost">
                    Cost &amp; currency
                  </label>
                  <div style={{ display: "flex", gap: 6 }}>
                    <select
                      className={styles.select}
                      style={{ width: 88, flex: "none" }}
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      id="as-cost"
                      type="number"
                      step="0.01"
                      min="0"
                      className={styles.input}
                      placeholder="0.00"
                      value={costInput}
                      onChange={(e) => setCostInput(e.target.value)}
                    />
                  </div>
                </div>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="as-cycle">
                    Billing cycle &amp; status
                  </label>
                  <div style={{ display: "flex", gap: 6 }}>
                    <select
                      id="as-cycle"
                      className={styles.select}
                      value={billingCycle}
                      onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                    >
                      {BILLING_CYCLES.map((b) => (
                        <option key={b.value} value={b.value}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                    <select
                      className={styles.select}
                      value={status}
                      onChange={(e) => setStatus(e.target.value as AssetStatus)}
                    >
                      <option value="active">Active</option>
                      <option value="reclaimed">Reclaimed</option>
                      <option value="retired">Retired</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="as-renew">
                  Renewal / expiry date
                </label>
                <input
                  id="as-renew"
                  type="date"
                  className={styles.input}
                  value={renewalDate}
                  onChange={(e) => setRenewalDate(e.target.value)}
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="as-notes">
                  Notes
                </label>
                <textarea
                  id="as-notes"
                  className={styles.textarea}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {error ? <p className={styles.error}>{error}</p> : null}

              <div className={styles.formActions}>
                <button type="button" className={ui.secondaryButton} onClick={() => setOpenModal(false)}>
                  Cancel
                </button>
                <button type="submit" className={ui.primaryButton} disabled={busy}>
                  {busy ? "Saving…" : editing ? "Save changes" : "Add asset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
