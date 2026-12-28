"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import {
  CLIENT_STATUSES,
  CURRENCIES,
  billingLabel,
  clientStatusLabel,
  dealStageLabel,
  formatMoneyMinor,
  type ClientDetailResponse,
  type ClientStatus,
  type CurrencyCode,
} from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import styles from "./Erp.module.css";

export function ClientDetailWorkspace({ initial }: { initial: ClientDetailResponse }) {
  const router = useRouter();
  const c = initial.client;

  const [name, setName] = useState(c.name);
  const [status, setStatus] = useState<ClientStatus>(c.status);
  const [currency, setCurrency] = useState<CurrencyCode>(c.currency);
  const [billingEmail, setBillingEmail] = useState(c.billingEmail ?? "");
  const [taxId, setTaxId] = useState(c.taxId ?? "");
  const [billingAddress, setBillingAddress] = useState(c.billingAddress);
  const [notes, setNotes] = useState(c.notes);
  const [accountOwnerId, setAccountOwnerId] = useState(c.accountOwnerId ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add contact state
  const [ctName, setCtName] = useState("");
  const [ctEmail, setCtEmail] = useState("");
  const [ctPhone, setCtPhone] = useState("");
  const [ctRole, setCtRole] = useState("");
  const [ctPrimary, setCtPrimary] = useState(false);
  const [ctBilling, setCtBilling] = useState(false);
  const [ctBusy, setCtBusy] = useState(false);

  async function saveClient(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await api(`/erp/clients/${c.id}`, {
        body: {
          name: name.trim(),
          slug: c.slug,
          status,
          currency,
          billingEmail: billingEmail.trim() || null,
          taxId: taxId.trim() || null,
          billingAddress: billingAddress.trim(),
          notes: notes.trim(),
          accountOwnerId: accountOwnerId || null,
        },
      });
      setFeedback("Client details saved.");
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't save changes.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete client "${c.name}"? Linked projects will stay, unlinked from this client.`)) return;
    setSaving(true);
    try {
      await api(`/erp/clients/${c.id}/remove`, { method: "POST" });
      router.push("/clients");
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't delete client.");
        setSaving(false);
      }
    }
  }

  async function handleAddContact(e: FormEvent) {
    e.preventDefault();
    if (!ctName.trim() || !ctEmail.trim()) return;
    setCtBusy(true);
    setError(null);
    try {
      await api(`/erp/clients/${c.id}/contacts`, {
        body: {
          name: ctName.trim(),
          email: ctEmail.trim(),
          phone: ctPhone.trim(),
          roleTitle: ctRole.trim(),
          isPrimary: ctPrimary,
          isBilling: ctBilling,
        },
      });
      setCtName("");
      setCtEmail("");
      setCtPhone("");
      setCtRole("");
      setCtPrimary(false);
      setCtBilling(false);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't add contact.");
      }
    } finally {
      setCtBusy(false);
    }
  }

  async function handleRemoveContact(contactId: string) {
    try {
      await api(`/erp/contacts/${contactId}/remove`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Couldn't remove contact.");
      }
    }
  }

  return (
    <div className={ui.page}>
      <PageHeader
        title={c.name}
        subtitle={`${clientStatusLabel(c.status)} · ${c.currency} · Account owner: ${c.accountOwnerName ?? "Unassigned"}`}
        breadcrumb={[{ href: "/clients", label: "Clients" }]}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/deals" className={ui.secondaryButton}>
              View deals
            </Link>
            {initial.isOwner ? (
              <button type="button" className={styles.miniDanger} onClick={handleDelete} disabled={saving}>
                Delete client
              </button>
            ) : null}
          </div>
        }
      />

      {error ? (
        <div className={styles.error} role="alert">
          {error}
        </div>
      ) : null}

      <div className={ui.columns}>
        <div className={`${ui.mainColumn} ${styles.stack}`}>
          <section className={ui.card} aria-labelledby="client-details-heading">
            <div className={ui.cardHeader}>
              <h2 id="client-details-heading" className={ui.cardTitle}>
                Organization &amp; billing profile
              </h2>
              {feedback ? <span className={styles.badgeSuccess}>{feedback}</span> : null}
            </div>
            <form onSubmit={saveClient} className={styles.modalBody}>
              <div className={styles.grid2}>
                <label className={styles.field}>
                  <span>Organization name</span>
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} />
                </label>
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
              </div>
              <div className={styles.grid2}>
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
                  <span>Billing email</span>
                  <input type="email" value={billingEmail} onChange={(e) => setBillingEmail(e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span>Tax / VAT ID</span>
                  <input type="text" value={taxId} onChange={(e) => setTaxId(e.target.value)} />
                </label>
              </div>
              <label className={styles.field}>
                <span>Billing address</span>
                <input type="text" value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} />
              </label>
              <label className={styles.field}>
                <span>Notes</span>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
              <div>
                <button type="submit" className={ui.primaryButton} disabled={saving}>
                  {saving ? "Saving…" : "Save profile"}
                </button>
              </div>
            </form>
          </section>

          <section className={ui.card} aria-labelledby="contracts-heading">
            <div className={ui.cardHeader}>
              <h2 id="contracts-heading" className={ui.cardTitle}>
                Contracts ({initial.contracts.length})
              </h2>
            </div>
            {initial.contracts.length === 0 ? (
              <p className={ui.muted} style={{ padding: 16 }}>
                No contracts yet. Convert a Won deal or add a contract directly on a linked project page.
              </p>
            ) : (
              initial.contracts.map((k) => (
                <div key={k.id} className={styles.itemRow}>
                  <div className={styles.itemMain}>
                    <div className={styles.itemTitleRow}>
                      <strong>{k.title}</strong>
                      <span className={k.status === "active" ? styles.badgeSuccess : styles.badge}>{k.status}</span>
                      <span className={styles.badgePrimary}>{billingLabel(k.billingModel)}</span>
                    </div>
                    <span className={styles.muted}>
                      Project:{" "}
                      <Link href={`/projects/${k.projectId}`} className={styles.link}>
                        {k.projectName}
                      </Link>
                      {k.startDate ? ` · Start ${k.startDate}` : ""}
                      {k.renewalDate ? ` · Renewal ${k.renewalDate}` : ""}
                    </span>
                  </div>
                  <div className={styles.itemRight}>
                    <span className={`${styles.mono}`} style={{ fontWeight: 600 }}>
                      {formatMoneyMinor(k.totalValueMinor, k.currency)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className={ui.card} aria-labelledby="contacts-heading">
            <div className={ui.cardHeader}>
              <h2 id="contacts-heading" className={ui.cardTitle}>
                Client contacts ({initial.contacts.length})
              </h2>
            </div>
            {initial.contacts.map((ct) => (
              <div key={ct.id} className={styles.itemRow}>
                <div className={styles.itemMain}>
                  <div className={styles.itemTitleRow}>
                    <strong>{ct.name}</strong>
                    {ct.roleTitle ? <span className={styles.muted}>{ct.roleTitle}</span> : null}
                    {ct.isPrimary ? <span className={styles.badgePrimary}>Primary</span> : null}
                    {ct.isBilling ? <span className={styles.badgeSuccess}>Billing</span> : null}
                  </div>
                  <span className={styles.muted}>
                    {ct.email}
                    {ct.phone ? ` · ${ct.phone}` : ""}
                  </span>
                </div>
                <button type="button" className={styles.miniDanger} onClick={() => handleRemoveContact(ct.id)}>
                  Remove
                </button>
              </div>
            ))}
            <form onSubmit={handleAddContact} className={styles.inlineForm}>
              <label className={styles.field} style={{ flex: "1 1 150px" }}>
                <span>Name</span>
                <input type="text" required placeholder="Contact name" value={ctName} onChange={(e) => setCtName(e.target.value)} />
              </label>
              <label className={styles.field} style={{ flex: "1 1 170px" }}>
                <span>Email</span>
                <input type="email" required placeholder="email@client.com" value={ctEmail} onChange={(e) => setCtEmail(e.target.value)} />
              </label>
              <label className={styles.field} style={{ flex: "1 1 120px" }}>
                <span>Role</span>
                <input type="text" placeholder="CTO / Bursar" value={ctRole} onChange={(e) => setCtRole(e.target.value)} />
              </label>
              <label className={styles.field} style={{ flex: "1 1 120px" }}>
                <span>Phone</span>
                <input type="text" placeholder="+234…" value={ctPhone} onChange={(e) => setCtPhone(e.target.value)} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                <input type="checkbox" checked={ctPrimary} onChange={(e) => setCtPrimary(e.target.checked)} /> Primary
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                <input type="checkbox" checked={ctBilling} onChange={(e) => setCtBilling(e.target.checked)} /> Billing
              </label>
              <button type="submit" className={styles.miniPrimary} disabled={ctBusy}>
                {ctBusy ? "Adding…" : "+ Add contact"}
              </button>
            </form>
          </section>
        </div>

        <div className={`${ui.sideColumn} ${styles.stack}`}>
          <section className={ui.card} aria-labelledby="linked-projects-heading">
            <div className={ui.cardHeader}>
              <h2 id="linked-projects-heading" className={ui.cardTitle}>
                Linked projects ({initial.projects.length})
              </h2>
            </div>
            {initial.projects.length === 0 ? (
              <p className={ui.muted} style={{ padding: 14 }}>
                No projects linked yet.
              </p>
            ) : (
              initial.projects.map((p) => (
                <div key={p.id} className={styles.itemRow}>
                  <div className={styles.itemMain}>
                    <Link href={`/projects/${p.id}`} className={styles.link}>
                      {p.name}
                    </Link>
                    <span className={styles.muted}>
                      Stage: {p.stage ?? "Not set"}
                      {p.targetLaunchDate ? ` · Launch ${p.targetLaunchDate}` : ""}
                    </span>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className={ui.card} aria-labelledby="client-deals-heading">
            <div className={ui.cardHeader}>
              <h2 id="client-deals-heading" className={ui.cardTitle}>
                Deals ({initial.deals.length})
              </h2>
              <Link href="/deals" className={ui.textLink}>
                Pipeline
              </Link>
            </div>
            {initial.deals.length === 0 ? (
              <p className={ui.muted} style={{ padding: 14 }}>
                No deals recorded for this client.
              </p>
            ) : (
              initial.deals.map((d) => (
                <div key={d.id} className={styles.itemRow}>
                  <div className={styles.itemMain}>
                    <div className={styles.itemTitleRow}>
                      <strong>{d.title}</strong>
                      <span className={d.stage === "won" ? styles.badgeSuccess : styles.badge}>
                        {dealStageLabel(d.stage)}
                      </span>
                    </div>
                    <span className={`${styles.muted} ${styles.mono}`}>
                      {formatMoneyMinor(d.estimatedValueMinor, d.currency)} · {d.probability}%
                    </span>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
