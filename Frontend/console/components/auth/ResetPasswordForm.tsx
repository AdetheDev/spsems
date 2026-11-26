"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CheckIcon, DotIcon } from "@/components/Icons";
import { PasswordField } from "./PasswordField";
import styles from "./auth.module.css";

const MIN_LENGTH = 12;

type Props = { token: string; email: string };

export function ResetPasswordForm({ token, email }: Props) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);

  const rules = [
    { label: `At least ${MIN_LENGTH} characters`, met: password.length >= MIN_LENGTH },
    { label: "Both passwords match", met: password.length > 0 && password === confirm },
    // Only the server knows past passwords, so this one is checked when saving.
    { label: "Not used on this account before", met: null },
  ];
  const ready = rules.every((r) => r.met !== false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!ready) return;
    setSaving(true);
    // TODO: send `token` and `password` to the auth API. If it rejects a reused password,
    // mark the third rule as failed and clear `saving`.
    void token;
    router.push("/sign-in");
  }

  return (
    <form className={`${styles.form} ${styles.formTight}`} onSubmit={handleSubmit} noValidate>
      <div className={styles.heading}>
        <h1>Set a new password</h1>
        {email ? <p>For {email}.</p> : null}
      </div>

      {/* Lets password managers save the new password against the right account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />

      <PasswordField
        id="new-password"
        label="New password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        invalid={attempted && !rules[0].met}
        describedBy="password-rules"
      />
      <PasswordField
        id="confirm-password"
        label="Confirm new password"
        value={confirm}
        onChange={setConfirm}
        autoComplete="new-password"
        invalid={attempted && !rules[1].met}
        describedBy="password-rules"
      />

      <ul id="password-rules" className={styles.rules} aria-live="polite">
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={
              rule.met ? styles.ruleMet : attempted && rule.met === false ? styles.ruleFailed : ""
            }
          >
            {rule.met ? <CheckIcon /> : <DotIcon />}
            {rule.label}
            <span className={styles.srOnly}>
              {rule.met ? " (done)" : rule.met === false ? " (not yet)" : " (checked when you save)"}
            </span>
          </li>
        ))}
      </ul>

      <button type="submit" className={styles.submit} disabled={saving}>
        {saving ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}

/** Shown when the page is opened without a reset token, e.g. a cut-off link. */
export function ResetLinkBroken() {
  return (
    <div className={`${styles.form} ${styles.formTight}`}>
      <div className={styles.heading}>
        <h1>This link doesn&apos;t work</h1>
        <p>The reset link is incomplete. Ask for a new one and use the link in that email.</p>
      </div>
      <Link href="/forgot-password" className={styles.submit}>
        Send a new reset link
      </Link>
    </div>
  );
}
