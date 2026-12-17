"use client";

import { useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import type { ConsoleSettings } from "@/lib/types";
import field from "../auth/AuthForm.module.css";
import ui from "./console.module.css";
import { PageHeader } from "./PageHeader";
import styles from "./SettingsForm.module.css";
import { Toggle } from "./Toggle";

type ToggleKey = "requireTwoStepForProduction" | "signOutAfterIdle" | "weeklyAccessSummary";

const TOGGLES: { key: ToggleKey; title: string; hint: string }[] = [
  {
    key: "requireTwoStepForProduction",
    title: "Require two-step sign-in for production",
    hint: "People without it can still reach projects and staging.",
  },
  {
    key: "signOutAfterIdle",
    title: "Sign out after 30 minutes without activity",
    hint: "Applies to every device.",
  },
  {
    key: "weeklyAccessSummary",
    title: "Email a weekly access summary to owners and admins",
    hint: "Sent Mondays at 08:00 UTC: roles, who can reach production, two-step, access changes, deploys and uptime.",
  },
];

export function SettingsForm({ initial }: { initial: ConsoleSettings }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const dirty = (Object.keys(draft) as (keyof ConsoleSettings)[]).some((k) => draft[k] !== saved[k]);

  function update<K extends keyof ConsoleSettings>(key: K, value: ConsoleSettings[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
    setStatus(null);
    if (error) setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty) {
      setStatus("No changes to save.");
      return;
    }
    if (!draft.workspaceName.trim()) {
      setError("Give the workspace a name.");
      return;
    }
    const domain = draft.allowedEmailDomain.trim().replace(/^@/, "");
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain)) {
      setError("Enter a domain like example.com, without the @.");
      return;
    }
    try {
      const { settings } = await api<{ settings: ConsoleSettings }>("/settings", {
        method: "PUT",
        body: { ...draft, workspaceName: draft.workspaceName.trim(), allowedEmailDomain: domain },
      });
      setDraft(settings);
      setSaved(settings);
      setError(null);
      setStatus("Changes saved.");
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't save the settings.");
    }
  }

  return (
    <form className={ui.page} onSubmit={handleSubmit} noValidate>
      <PageHeader
        title="Settings"
        subtitle="Rules that apply to everyone on the console."
        sample={false}
        actions={
          <button type="submit" className={ui.primaryButton}>
            Save changes
          </button>
        }
      />

      {error ? (
        <p className={field.error} role="alert">
          {error}
        </p>
      ) : status ? (
        <p className={styles.status} role="status">
          {status}
        </p>
      ) : null}

      <section className={`${ui.card} ${styles.card} ${styles.signIn}`} aria-labelledby="signin-heading">
        <h2 id="signin-heading" className={ui.cardTitle}>
          Sign-in
        </h2>
        <ul className={styles.list}>
          {TOGGLES.map((t) => (
            <li key={t.key} className={styles.setting}>
              <div className={styles.text}>
                <span id={`${t.key}-title`} className={styles.title}>
                  {t.title}
                </span>
                <span id={`${t.key}-hint`} className={styles.hint}>
                  {t.hint}
                </span>
              </div>
              <Toggle
                checked={draft[t.key]}
                onChange={(v) => update(t.key, v)}
                labelledBy={`${t.key}-title`}
                describedBy={`${t.key}-hint`}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className={`${ui.card} ${styles.card} ${styles.workspace}`} aria-labelledby="workspace-heading">
        <h2 id="workspace-heading" className={ui.cardTitle}>
          Workspace
        </h2>
        <div className={field.field}>
          <label htmlFor="workspace-name" className={field.label}>
            Workspace name
          </label>
          <div className={field.input}>
            <input
              id="workspace-name"
              value={draft.workspaceName}
              onChange={(e) => update("workspaceName", e.target.value)}
            />
          </div>
        </div>
        <div className={field.field}>
          <label htmlFor="email-domain" className={field.label}>
            Allowed email domain
          </label>
          <div className={field.input}>
            <input
              id="email-domain"
              autoCapitalize="none"
              spellCheck={false}
              value={draft.allowedEmailDomain}
              onChange={(e) => update("allowedEmailDomain", e.target.value)}
              aria-describedby="email-domain-hint"
            />
          </div>
          <p id="email-domain-hint" className={styles.hint}>
            Only addresses on this domain can be invited.
          </p>
        </div>
      </section>
    </form>
  );
}
