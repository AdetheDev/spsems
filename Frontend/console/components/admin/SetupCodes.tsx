"use client";

import { useState, type FormEvent } from "react";
import ui from "@/components/ui/ui.module.css";
import { useAction } from "@/components/ui/useAction";
import { api } from "@/lib/api/client";
import type { SetupCode } from "@/lib/types";

type Option = { id: string; name: string };

/**
 * Issues a setup code. The code is shown once, here: the backend keeps only a hash. With a
 * single institution the picker is skipped.
 */
export function IssueCodeForm({ institutions }: { institutions: Option[] }) {
  const { run, busy, error, setError } = useAction();
  const [institutionId, setInstitutionId] = useState(institutions.length === 1 ? institutions[0]!.id : "");
  const [issued, setIssued] = useState<{ code: string; institution: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!institutionId) {
      setError("Pick the institution the code is for.");
      return;
    }
    const res = await run(() => api<{ code: string; setupCode: SetupCode }>("/setup-codes", { body: { institutionId } }));
    if (res) {
      setIssued({ code: res.code, institution: res.setupCode.institutionName });
      setCopied(false);
    }
  }

  if (!institutions.length) return <p className={ui.muted}>Add an institution before issuing setup codes.</p>;

  return (
    <form className={ui.padded} onSubmit={submit} noValidate>
      {issued ? (
        <div className={ui.secret} role="status">
          <span className={ui.label}>Setup code for {issued.institution}</span>
          <span className={ui.code}>{issued.code}</span>
          <span className={ui.hint}>
            Copy it now: it won&apos;t be shown again. Send it to the institution&apos;s project office by a
            channel you trust. It works once and expires in 14 days.
          </span>
          <div className={ui.actions}>
            <button
              type="button"
              className={`${ui.secondary} ${ui.small}`}
              onClick={() => navigator.clipboard.writeText(issued.code).then(() => setCopied(true))}
            >
              {copied ? "Copied" : "Copy code"}
            </button>
            <button type="button" className={`${ui.secondary} ${ui.small}`} onClick={() => setIssued(null)}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <>
          {institutions.length > 1 ? (
            <div className={ui.field}>
              <label htmlFor="code-institution" className={ui.label}>
                Institution
              </label>
              <select
                id="code-institution"
                className={ui.select}
                value={institutionId}
                onChange={(e) => setInstitutionId(e.target.value)}
              >
                <option value="">Choose…</option>
                {institutions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {error ? (
            <p className={ui.error} role="alert">
              {error}
            </p>
          ) : null}
          <div className={ui.actions}>
            <button type="submit" className={ui.button} disabled={busy}>
              {busy ? "Issuing…" : "Issue setup code"}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

export function RevokeButton({ id }: { id: string }) {
  const { run, busy, error } = useAction();
  return (
    <>
      <button
        type="button"
        className={`${ui.danger} ${ui.small}`}
        disabled={busy}
        onClick={() => {
          if (window.confirm("Revoke this setup code? It stops working at once.")) void run(() => api(`/setup-codes/${id}/revoke`, { method: "POST" }));
        }}
      >
        {busy ? "Revoking…" : "Revoke"}
      </button>
      {error ? <span className={ui.error}> {error}</span> : null}
    </>
  );
}
