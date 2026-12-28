"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import type { Role } from "@/lib/types";
import field from "../auth/AuthForm.module.css";
import ui from "./console.module.css";
import styles from "./InviteForm.module.css";

type Props = {
  projects: { id: string; name: string }[];
  roleHints: Record<Role, string>;
};

const ROLES: Role[] = ["Developer", "Finance", "Admin", "Owner"];

export function InviteForm({ projects, roleHints }: Props) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("Developer");
  const [projectIds, setProjectIds] = useState<string[]>(projects.map((p) => p.id));
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [emailSent, setEmailSent] = useState(true);

  function toggleProject(id: string) {
    setProjectIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError("Enter their name and work email.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (projectIds.length === 0) {
      setError("Pick at least one project.");
      return;
    }
    setError(null);
    setSending(true);
    try {
      const result = await api<{ emailSent: boolean }>("/invites", {
        body: { name: name.trim(), email: email.trim(), role: role.toLowerCase(), projectIds },
      });
      setEmailSent(result.emailSent);
      setSent(true);
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't send the invite.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className={`${ui.card} ${styles.card}`} role="status">
        <p>
          {emailSent ? "Invite sent to " : "Added "}
          <strong>{email.trim()}</strong> as {role}
          {emailSent ? "." : ". They already had an account, so they can sign in with it now."}
        </p>
        <div className={styles.actions}>
          <Link href="/team" className={ui.primaryButton}>
            Back to team
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form className={`${ui.card} ${styles.card}`} onSubmit={handleSubmit} noValidate>
      <div className={field.field}>
        <label htmlFor="invite-name" className={field.label}>
          Name
        </label>
        <div className={field.input}>
          <input
            id="invite-name"
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            required
          />
        </div>
      </div>

      <div className={field.field}>
        <label htmlFor="invite-email" className={field.label}>
          Work email
        </label>
        <div className={field.input}>
          <input
            id="invite-email"
            type="email"
            autoComplete="off"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
      </div>

      <fieldset className={styles.group}>
        <legend className={field.label}>Role</legend>
        {ROLES.map((r) => {
          // Matches Figma: the Owner option is shown but not selectable from this form.
          const disabled = r === "Owner";
          const checked = role === r;
          return (
            <label
              key={r}
              className={`${styles.option} ${checked ? styles.optionChecked : ""} ${disabled ? styles.optionDisabled : ""}`}
            >
              <input
                type="radio"
                name="role"
                value={r}
                checked={checked}
                disabled={disabled}
                onChange={() => setRole(r)}
                className={styles.visuallyHidden}
              />
              <span className={styles.radio} aria-hidden="true">
                {checked ? <Image src="/icons/radio-on.svg" alt="" width={20} height={20} /> : null}
              </span>
              <span className={styles.optionText}>
                <span className={styles.optionTitle}>{r}</span>
                <span className={styles.optionHint}>{roleHints[r]}</span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <fieldset className={`${styles.group} ${styles.projects}`}>
        <legend className={field.label}>Projects</legend>
        {projects.map((p) => {
          const checked = projectIds.includes(p.id);
          return (
            <label key={p.id} className={styles.check}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleProject(p.id)}
                className={styles.visuallyHidden}
              />
              <span className={`${styles.checkbox} ${checked ? styles.checkboxOn : ""}`} aria-hidden="true">
                {checked ? (
                  <span className={styles.tick}>
                    <Image src="/icons/check-dark.svg" alt="" width={10.9333} height={7.93333} />
                  </span>
                ) : null}
              </span>
              {p.name}
            </label>
          );
        })}
      </fieldset>

      <p className={styles.note}>They must turn on two-step sign-in before they can reach production.</p>

      {error ? (
        <p className={field.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.actions}>
        <button type="submit" className={ui.primaryButton} disabled={sending}>
          {sending ? "Sending…" : "Send invite"}
        </button>
        <Link href="/team" className={ui.secondaryButton}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
