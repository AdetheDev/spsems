"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import { STAGES, type Role, type Stage } from "@/lib/types";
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

/** Owners and admins: put a teammate on this project. */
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
        <option value="">Add person…</option>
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

export function RemovePerson({ projectId, userId, name }: { projectId: string; userId: string; name: string }) {
  const { run, busy, error } = useAction();
  return (
    <>
      <button
        type="button"
        className={f.danger}
        disabled={busy}
        onClick={() => {
          if (window.confirm(`Take ${name} off this project?`))
            void run(() => api(`/projects/${encodeURIComponent(projectId)}/people/${userId}/remove`, { method: "POST" }));
        }}
      >
        Remove
      </button>
      {error ? <span className={f.error}> {error}</span> : null}
    </>
  );
}

/**
 * Records a deploy's result. When the viewer may not deploy here, says why instead (the backend
 * checks the same rules).
 */
export function RecordDeploy({ environmentId, blocker }: { environmentId: string; blocker: string | null }) {
  const { run, busy, error } = useAction();
  if (blocker) return <p className={f.hint}>{blocker}</p>;
  const record = (result: "succeeded" | "failed") =>
    void run(() => api(`/environments/${encodeURIComponent(environmentId)}/deploys`, { body: { result } }));
  return (
    <span className={f.row}>
      <button type="button" className={f.small} disabled={busy} onClick={() => record("succeeded")}>
        Record a deploy
      </button>
      <button type="button" className={f.small} disabled={busy} onClick={() => record("failed")}>
        Record a failed deploy
      </button>
      {error ? <span className={f.error}>{error}</span> : null}
    </span>
  );
}
