"use client";

import { api } from "@/lib/api/client";
import f from "./forms.module.css";
import styles from "./Hosting.module.css";
import { CopyButton } from "./HostingCard";
import { useAction } from "./useAction";

/** Owners and admins: turn on page-view and error tracking for the project's site. */
export function SetUpTracking({ projectId }: { projectId: string }) {
  const { run, busy, error } = useAction();
  return (
    <span className={f.row}>
      <button
        type="button"
        className={f.small}
        disabled={busy}
        onClick={() => void run(() => api(`/projects/${projectId}/analytics/set-up`, { method: "POST" }))}
      >
        {busy ? "Setting up…" : "Set up site tracking"}
      </button>
      {error ? <span className={f.error}>{error}</span> : null}
    </span>
  );
}

export function Snippet({ value }: { value: string }) {
  return (
    <div className={styles.copy}>
      <pre className={styles.snippet}>{value}</pre>
      <CopyButton value={value} label="Copy snippet" />
    </div>
  );
}
