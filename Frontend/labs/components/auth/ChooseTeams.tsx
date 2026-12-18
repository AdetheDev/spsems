"use client";

import { useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import { TEAMS_LATER_COOKIE } from "@/lib/nav";
import type { TeamChoices } from "@/lib/types";
import form from "./AuthForm.module.css";
import styles from "./ChooseTeams.module.css";
import status from "./StatusCard.module.css";

/** Full page load on purpose: the overview is drawn fresh, without the redirect back here. */
// eslint-disable-next-line @next/next/no-location-assign-relative-destination
const open = () => window.location.assign("/overview");

export function ChooseTeams({ projects }: { projects: TeamChoices["projects"] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/teams/mine", { body: { teamIds: picked } });
      open();
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "That didn't save. Try again.");
      setBusy(false);
    }
  }

  function later() {
    // Asks again tomorrow.
    document.cookie = `${TEAMS_LATER_COOKIE}=1; path=/; max-age=86400; samesite=lax`;
    open();
  }

  return (
    <form className={status.card} onSubmit={join}>
      <h1 className={status.title}>Choose your teams</h1>
      <p className={status.body}>
        Pick every team you&apos;ll work with. The team&apos;s lead gives you tasks and approves the ones you add. After
        this, an owner or admin can change your teams.
      </p>
      {projects.map((project) => (
        <fieldset key={project.id} className={styles.project}>
          <legend>{project.name}</legend>
          {project.teams.map((team) => (
            <label key={team.id} className={styles.team}>
              <input
                type="checkbox"
                checked={picked.includes(team.id)}
                onChange={(e) =>
                  setPicked(e.target.checked ? [...picked, team.id] : picked.filter((id) => id !== team.id))
                }
              />
              {team.name}
            </label>
          ))}
        </fieldset>
      ))}
      {error ? (
        <p className={form.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={status.actions}>
        <button type="submit" className={`${form.submit} ${styles.join}`} disabled={busy || !picked.length}>
          {busy ? "Saving…" : picked.length > 1 ? `Join ${picked.length} teams` : "Join team"}
        </button>
        <button type="button" className={styles.later} onClick={later} disabled={busy}>
          Choose later
        </button>
      </div>
    </form>
  );
}
