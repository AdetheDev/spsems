"use client";

import { useState } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import { STAGES, type Role, type Stage } from "@/lib/types";
import ui from "./console.module.css";
import f from "./forms.module.css";
import { useAction } from "./useAction";

/** Owners only: change a teammate's role or remove them from Legend Labs. */
export function MemberActions({ id, name, role }: { id: string; name: string; role: Role }) {
  const { run, busy, error } = useAction();
  return (
    <span className={f.row}>
      <label className={f.srOnly} htmlFor={`role-${id}`}>
        Role for {name}
      </label>
      <select
        id={`role-${id}`}
        className={`${f.select} ${f.smallSelect}`}
        value={role.toLowerCase()}
        disabled={busy}
        onChange={(e) => void run(() => api(`/members/${id}/role`, { body: { role: e.target.value } }))}
      >
        <option value="developer">Developer</option>
        <option value="finance">Finance</option>
        <option value="admin">Admin</option>
        <option value="owner">Owner</option>
      </select>
      <button
        type="button"
        className={f.danger}
        disabled={busy}
        onClick={() => {
          if (window.confirm(`Remove ${name} from Legend Labs? They're signed out at once.`))
            void run(() => api(`/members/${id}/remove`, { method: "POST" }));
        }}
      >
        Remove
      </button>
      {error ? <span className={f.error}>{error}</span> : null}
    </span>
  );
}

/**
 * Opens the project's own console. The SPSEMS console shares this sign-in, so it opens signed in
 * (when the person is on its team); any other console opens in a new tab.
 */
export function OpenConsole({ url, signIn }: { url: string; signIn: boolean }) {
  const [opening, setOpening] = useState(false);
  if (!signIn) {
    return (
      <a href={url} className={ui.secondaryButton} target="_blank" rel="noopener noreferrer">
        Open console
      </a>
    );
  }
  return (
    <a
      href={url}
      className={ui.secondaryButton}
      aria-busy={opening}
      onClick={async (event) => {
        event.preventDefault();
        setOpening(true);
        try {
          const { url: signedIn } = await api<{ url: string }>("/auth/handoff", { body: { to: "console" } });
          window.location.assign(signedIn);
        } catch (err) {
          // Not on the console's team (or it failed): open it and let it ask for a sign-in.
          if (!redirectForAuthError(err)) window.location.assign(url);
        }
      }}
    >
      {opening ? "Opening…" : "Open console"}
    </a>
  );
}

/** Owners and admins: set, change or clear the project's console link. */
export function ConsoleLinkEditor({ projectId, url }: { projectId: string; url: string | null }) {
  const { run, busy, error, setError } = useAction();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(url ?? "");

  if (!editing) {
    return (
      <span className={f.row}>
        <button
          type="button"
          className={f.small}
          onClick={() => {
            setValue(url ?? "");
            setError(null);
            setEditing(true);
          }}
        >
          {url ? "Change link" : "Add console link"}
        </button>
      </span>
    );
  }

  async function save(consoleUrl: string) {
    if (consoleUrl && !consoleUrl.startsWith("https://")) return setError("Use an https:// link.");
    const done = await run(() => api(`/projects/${encodeURIComponent(projectId)}/console`, { body: { consoleUrl } }));
    if (done) setEditing(false);
  }

  return (
    <form
      className={f.padded}
      style={{ padding: 0 }}
      onSubmit={(e) => {
        e.preventDefault();
        void save(value.trim());
      }}
    >
      <label htmlFor="console-url" className={f.srOnly}>
        Console link
      </label>
      <input
        id="console-url"
        type="url"
        className={f.select}
        placeholder="https://…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoFocus
      />
      <span className={f.row}>
        <button type="submit" className={f.small} disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
        {url ? (
          <button type="button" className={f.danger} disabled={busy} onClick={() => void save("")}>
            Remove
          </button>
        ) : null}
        <button type="button" className={f.small} disabled={busy} onClick={() => setEditing(false)}>
          Cancel
        </button>
      </span>
      {error ? <span className={f.error}>{error}</span> : null}
    </form>
  );
}

/** Owners and admins: move the project on (or back) a stage. */
export function StageSelect({ projectId, stage }: { projectId: string; stage: Stage | null }) {
  const { run, busy, error } = useAction();
  return (
    <span className={f.row}>
      <select
        aria-label="Change stage"
        className={`${f.select} ${f.smallSelect}`}
        value={stage ?? ""}
        disabled={busy}
        onChange={(e) =>
          void run(() => api(`/projects/${encodeURIComponent(projectId)}/stage`, { body: { stage: e.target.value } }))
        }
      >
        {stage ? null : (
          <option value="" disabled>
            Choose a stage…
          </option>
        )}
        {STAGES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      {error ? <span className={f.error}>{error}</span> : null}
    </span>
  );
}

/** Owner only: put a teammate on this project. */
export function AddPerson({ projectId, candidates }: { projectId: string; candidates: { id: string; name: string }[] }) {
  const { run, busy, error } = useAction();
  const [userId, setUserId] = useState("");
  if (!candidates.length) return null;
  return (
    <span className={f.row}>
      <label className={f.srOnly} htmlFor="add-person">
        Add someone to this project
      </label>
      <select id="add-person" className={`${f.select} ${f.smallSelect}`} value={userId} onChange={(e) => setUserId(e.target.value)}>
        <option value="">Add teammate…</option>
        {candidates.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={f.small}
        disabled={busy || !userId}
        onClick={async () => {
          if (await run(() => api(`/projects/${encodeURIComponent(projectId)}/people`, { body: { userId } }))) setUserId("");
        }}
      >
        {busy ? "Adding…" : "Add"}
      </button>
      {error ? <span className={f.error}>{error}</span> : null}
    </span>
  );
}

/** Owner only: remove a teammate from this project with inline confirmation. */
export function RemovePerson({ projectId, userId, name }: { projectId: string; userId: string; name: string }) {
  const { run, busy, error } = useAction();
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <span className={f.row}>
        <button
          type="button"
          className={f.danger}
          disabled={busy}
          onClick={async () => {
            if (await run(() => api(`/projects/${encodeURIComponent(projectId)}/people/${userId}/remove`, { method: "POST" }))) {
              setConfirming(false);
            }
          }}
        >
          {busy ? "Removing…" : "Confirm"}
        </button>
        <button type="button" className={f.small} disabled={busy} onClick={() => setConfirming(false)}>
          Cancel
        </button>
        {error ? <span className={f.error}>{error}</span> : null}
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        className={f.small}
        style={{ color: "var(--color-danger)" }}
        disabled={busy}
        aria-label={`Remove ${name} from project`}
        onClick={() => setConfirming(true)}
      >
        Remove
      </button>
      {error ? <span className={f.error}> {error}</span> : null}
    </>
  );
}

/** Owners and admins: pull recent deployments and build logs directly from Vercel by entered domain. */
export function SyncVercelDeploys() {
  const { run, busy, error } = useAction();
  const [note, setNote] = useState<string | null>(null);

  async function sync() {
    setNote(null);
    const res = await run(() =>
      api<{
        synced: number;
        checked: number;
        skippedNoToken: number;
        unresolved?: string[];
        authError?: boolean;
      }>("/deploys/sync", { method: "POST" }),
    );
    if (!res) return;
    const unresolved = res.unresolved ?? [];
    if (res.synced > 0) {
      setNote(`Synced ${res.synced} new deploy${res.synced === 1 ? "" : "s"} from Vercel.`);
    } else if (res.authError) {
      setNote("Vercel rejected the API token (401/403). Check token scope and permissions.");
    } else if (res.checked === 0 && res.skippedNoToken > 0) {
      setNote("VERCEL_API_TOKEN isn't active on the backend yet — redeploy the backend or add a project key.");
    } else if (res.checked === 0) {
      setNote("Add a project domain first so Labs knows which Vercel deployments to fetch.");
    } else if (unresolved.length > 0) {
      setNote(`Checked ${res.checked} domain${res.checked === 1 ? "" : "s"}, not matched on Vercel: ${unresolved.join(", ")}.`);
    } else {
      setNote(`All ${res.checked} connected domain${res.checked === 1 ? "" : "s"} are up to date.`);
    }
  }

  return (
    <span className={f.row}>
      <button type="button" className={ui.primaryButton} disabled={busy} onClick={() => void sync()}>
        {busy ? "Syncing Vercel…" : "Sync from Vercel"}
      </button>
      {note ? <span className={f.hint} role="status">{note}</span> : null}
      {error ? <span className={f.error} role="alert">{error}</span> : null}
    </span>
  );
}
