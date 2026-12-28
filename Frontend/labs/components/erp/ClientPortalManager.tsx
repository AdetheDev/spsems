"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import type { ClientPortalLinksResponse } from "@/lib/erp";
import ui from "@/components/console/console.module.css";
import styles from "./Erp.module.css";

export function ClientPortalManager({
  clientId,
  initial,
}: {
  clientId: string;
  initial: ClientPortalLinksResponse;
}) {
  const router = useRouter();
  const [label, setLabel] = useState("Client Executive Portal");
  const [days, setDays] = useState("90");
  const [issuedUrl, setIssuedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function issueLink(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    setCopied(false);
    try {
      const res = await api<{ path: string }>(`/erp/clients/${clientId}/portal-links`, {
        method: "POST",
        body: JSON.stringify({
          label: label.trim() || "Client Portal",
          expiresInDays: Number(days) || 90,
        }),
      });
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      setIssuedUrl(`${origin}${res.path}`);
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not generate portal link.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setError(null);
    setBusy(true);
    try {
      await api(`/erp/portal-links/${id}/revoke`, { method: "POST" });
      router.refresh();
    } catch (err) {
      if (!redirectForAuthError(err)) {
        setError(err instanceof Error ? err.message : "Could not revoke link.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={ui.card} aria-labelledby="portal-links-heading">
      <div className={styles.sectionHead}>
        <div>
          <h2 id="portal-links-heading" className={ui.cardTitle}>
            Isolated Client Portal links
          </h2>
          <p className={styles.sectionSub}>
            Share a scoped link where this client can sign off milestones, approve change requests, view invoices,
            and print live 30-day Uptime SLA reports.
          </p>
        </div>
      </div>

      {issuedUrl ? (
        <div
          style={{
            margin: "0 18px 14px",
            padding: 14,
            borderRadius: 10,
            background: "var(--color-success-bg)",
            border: "1px solid color-mix(in srgb, var(--color-success) 35%, var(--color-border))",
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--color-success-text)" }}>
            Portal link generated — copy it now (shown only once):
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
            <code
              style={{
                flex: 1,
                minWidth: 200,
                padding: "6px 8px",
                borderRadius: 6,
                background: "var(--color-surface)",
                fontSize: 12,
                overflowWrap: "anywhere",
              }}
            >
              {issuedUrl}
            </code>
            <button
              type="button"
              className={ui.primaryButton}
              onClick={() => {
                void navigator.clipboard?.writeText(issuedUrl);
                setCopied(true);
              }}
            >
              {copied ? "Copied!" : "Copy link"}
            </button>
          </div>
        </div>
      ) : null}

      <form className={styles.inlineForm} onSubmit={issueLink}>
        <div className={styles.field} style={{ flex: "1 1 200px" }}>
          <label className={styles.label} htmlFor="pl-label">
            Link label
          </label>
          <input
            id="pl-label"
            className={styles.input}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            required
          />
        </div>
        <div className={styles.field} style={{ width: 120 }}>
          <label className={styles.label} htmlFor="pl-days">
            Expires (days)
          </label>
          <input
            id="pl-days"
            type="number"
            min="1"
            max="365"
            className={styles.input}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        </div>
        <button type="submit" className={ui.primaryButton} disabled={busy}>
          {busy ? "Generating…" : "+ Generate portal link"}
        </button>
      </form>

      {error ? (
        <p className={styles.error} style={{ margin: "0 18px 14px" }}>
          {error}
        </p>
      ) : null}

      {initial.links.length > 0 ? (
        <div className={styles.itemList}>
          {initial.links.map((lk) => (
            <div key={lk.id} className={styles.itemRow}>
              <div className={styles.itemLeft}>
                <div className={styles.itemTitleRow}>
                  <strong>{lk.label}</strong>
                  <span className={lk.active ? styles.badgeSuccess : styles.badgeDanger}>
                    {lk.active ? "Active" : "Revoked / Expired"}
                  </span>
                </div>
                <span className={styles.mutedSmall}>
                  Issued by {lk.createdByName}
                  {lk.lastAccessedAt ? ` · Last visited ${lk.lastAccessedAt.slice(0, 10)}` : " · Never visited yet"}
                </span>
              </div>
              {lk.active ? (
                <button
                  type="button"
                  className={styles.dangerBtn}
                  disabled={busy}
                  onClick={() => void revoke(lk.id)}
                >
                  Revoke
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
