"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import styles from "./AuthForm.module.css";
import { PasswordInput } from "./PasswordInput";
import own from "./ResetPasswordForm.module.css";

const MIN_LENGTH = 12;

type Props = {
  /** Account the reset link was issued for, shown in the subtitle when known. */
  email?: string;
  /** One-time token from the reset link. */
  token?: string;
  /** "invite" when the link came from an invite email: the person is setting a first password. */
  type?: "recovery" | "invite";
};

export function ResetPasswordForm({ email, token, type = "recovery" }: Props) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const longEnough = password.length >= MIN_LENGTH;
  const matches = password.length > 0 && password === confirm;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      setError("This reset link is missing its token. Request a new link and try again.");
      return;
    }
    if (!longEnough) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (!matches) {
      setError("The two passwords don't match.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await api("/auth/reset-password", { body: { token, type, password } });
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full load after a password change
      window.location.assign("/sign-in");
    } catch (err) {
      // Includes "used on this account before", which only the server can check.
      setError(err instanceof Error ? err.message : "Couldn't save the password. Try again.");
      setSaving(false);
    }
  }

  function clearError() {
    if (error) setError(null);
  }

  return (
    <form className={`${styles.form} ${styles.formTight}`} onSubmit={handleSubmit} noValidate>
      <div className={styles.heading}>
        <h1 className={styles.title}>Set a new password</h1>
        <p className={styles.subtitle}>
          {email ? `For ${email}. ` : null}Saving it signs you out on every other device.
        </p>
      </div>

      <div className={styles.field}>
        <div className={styles.labelRow}>
          <label htmlFor="new-password" className={styles.label}>
            New password
          </label>
        </div>
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            clearError();
          }}
          aria-describedby="password-rules"
          autoFocus
          required
        />
      </div>

      <div className={styles.field}>
        <div className={styles.labelRow}>
          <label htmlFor="confirm-password" className={styles.label}>
            Confirm new password
          </label>
        </div>
        <PasswordInput
          id="confirm-password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            clearError();
          }}
          aria-describedby="password-rules"
          required
        />
      </div>

      <ul id="password-rules" className={own.rules}>
        <Rule met={longEnough}>At least {MIN_LENGTH} characters</Rule>
        <Rule met={matches}>Both passwords match</Rule>
        {/* Only the server can check password history, so this stays neutral until it answers. */}
        <Rule met={false}>Not used on this account before</Rule>
      </ul>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <button type="submit" className={styles.submit} disabled={saving}>
        Save new password
      </button>
    </form>
  );
}

function Rule({ met, children }: { met: boolean; children: React.ReactNode }) {
  return (
    <li className={`${own.rule} ${met ? own.met : ""}`}>
      <span className={own.checkIcon} aria-hidden="true">
        <Image src="/icons/check.svg" alt="" width={12.15} height={8.775} />
      </span>
      <span>
        {children}
        <span className={own.srOnly}>{met ? " (done)" : " (not yet)"}</span>
      </span>
    </li>
  );
}
