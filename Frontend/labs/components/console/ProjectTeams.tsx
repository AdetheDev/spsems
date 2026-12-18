"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import type { ProjectTeam } from "@/lib/types";
import ui from "./console.module.css";
import f from "./forms.module.css";
import styles from "./ProjectTeams.module.css";
import { useAction } from "./useAction";

type Person = { id: string; name: string };

/**
 * This project's teams. Everyone sees who is on each; owners and admins add teams, put people on
 * them and choose who leads. A lead assigns and approves tasks for the people on their team.
 */
export function ProjectTeams({
  projectId,
  teams,
  everyone,
  canManage,
}: {
  projectId: string;
  teams: ProjectTeam[];
  /** Everyone in Legend Labs, for adding to a team. Empty unless `canManage`. */
  everyone: Person[];
  canManage: boolean;
}) {
  return (
    <section className={ui.card} aria-labelledby="teams-heading">
      <div className={ui.cardHeader}>
        <h2 id="teams-heading" className={ui.cardTitle}>
          Teams
        </h2>
      </div>
      <div className={styles.body}>
        {teams.length ? null : (
          <p className={ui.muted}>
            No teams yet.{canManage ? " Add the ones this project needs. New people choose theirs when they join." : ""}
          </p>
        )}
        {teams.map((team) => (
          <Team key={team.id} team={team} everyone={everyone} canManage={canManage} />
        ))}
        {canManage ? <AddTeam projectId={projectId} /> : null}
      </div>
    </section>
  );
}

function Team({ team, everyone, canManage }: { team: ProjectTeam; everyone: Person[]; canManage: boolean }) {
  const { run, busy, error } = useAction();
  const [userId, setUserId] = useState("");
  const [name, setName] = useState<string | null>(null);
  const on = new Set(team.people.map((p) => p.id));
  const others = everyone.filter((p) => !on.has(p.id));

  return (
    <div className={styles.team} role="group" aria-label={`${team.name} team`} aria-busy={busy}>
      {name === null ? (
        <div className={styles.head}>
          <h3>{team.name}</h3>
          {canManage ? (
            <span className={f.row}>
              <button type="button" className={f.small} aria-label={`Rename ${team.name}`} onClick={() => setName(team.name)}>
                Rename
              </button>
              <button
                type="button"
                className={f.danger}
                aria-label={`Delete ${team.name}`}
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Delete the ${team.name} team? The people on it stay on the project.`))
                    void run(() => api(`/teams/${team.id}/remove`, { method: "POST" }));
                }}
              >
                Delete
              </button>
            </span>
          ) : null}
        </div>
      ) : (
        <form
          className={styles.add}
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api(`/teams/${team.id}`, { body: { name } }))) setName(null);
          }}
        >
          <input
            className={f.select}
            aria-label={`New name for ${team.name}`}
            value={name}
            maxLength={60}
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className={f.small} disabled={busy || !name.trim()}>
            Save
          </button>
          <button type="button" className={f.small} onClick={() => setName(null)}>
            Cancel
          </button>
        </form>
      )}

      {team.people.length ? (
        <ul className={styles.people}>
          {team.people.map((p) => (
            <li key={p.id}>
              <span className={styles.person}>
                {p.name}
                {p.isYou ? " (you)" : ""}
                {p.isLead ? <span className={styles.lead}>Team lead</span> : null}
              </span>
              {canManage ? (
                <span className={f.row}>
                  <button
                    type="button"
                    className={f.small}
                    aria-label={p.isLead ? `Stop ${p.name} leading ${team.name}` : `Make ${p.name} lead of ${team.name}`}
                    disabled={busy}
                    onClick={() =>
                      void run(() => api(`/teams/${team.id}/people/${p.id}/lead`, { body: { isLead: !p.isLead } }))
                    }
                  >
                    {p.isLead ? "Remove as lead" : "Make lead"}
                  </button>
                  <button
                    type="button"
                    className={f.danger}
                    aria-label={`Take ${p.name} off ${team.name}`}
                    disabled={busy}
                    onClick={() => void run(() => api(`/teams/${team.id}/people/${p.id}/remove`, { method: "POST" }))}
                  >
                    Remove
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className={ui.muted}>No one on it yet.</p>
      )}

      {canManage && others.length ? (
        <form
          className={styles.add}
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api(`/teams/${team.id}/people`, { body: { userId } }))) setUserId("");
          }}
        >
          <select
            className={f.select}
            aria-label={`Add someone to ${team.name}`}
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">Add someone…</option>
            {others.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button type="submit" className={f.small} disabled={busy || !userId}>
            Add
          </button>
        </form>
      ) : null}
      {error ? (
        <p className={f.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function AddTeam({ projectId }: { projectId: string }) {
  const { run, busy, error } = useAction();
  const [name, setName] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => api(`/projects/${encodeURIComponent(projectId)}/teams`, { body: { name } }))) setName("");
      }}
    >
      <div className={styles.add}>
        <input
          className={f.select}
          aria-label="New team's name"
          placeholder="New team, e.g. Design"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className={f.small} disabled={busy || !name.trim()}>
          {busy ? "Adding…" : "Add team"}
        </button>
      </div>
      {error ? (
        <p className={f.error} role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
