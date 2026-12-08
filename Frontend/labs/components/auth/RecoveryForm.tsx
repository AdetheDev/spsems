"use client";

import { useState, type FormEvent } from "react";
import { api, pageAfterAuth, type AuthNext } from "@/lib/api/client";
import styles from "./AuthForm.module.css";
import { BackLink, Notice } from "./AuthFormParts";

/** Strip dashes and whitespace; codes may be typed with or without them. */
function normalize(code: string) {
  return code.replace(/[\s-]/g, "").toUpperCase();
}

export function RecoveryForm() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalize(code);
    if (!normalized) {
      setError("Enter one of your recovery codes.");
      return;
    }
    if (!/^[A-Z0-9]+$/.test(normalized)) {
      setError("Recovery codes only contain letters, numbers and dashes.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const { next } = await api<{ next: AuthNext }>("/auth/recover", { body: { code: normalized } });
      window.location.assign(pageAfterAuth(next, "/overview"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't check that code. Try again.");
      setLoading(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <BackLink href="/verify" />

      <div className={styles.heading}>
        <h1 className={styles.title}>Use a recovery code</h1>
        <p className={styles.subtitle}>
          Enter one of the recovery codes you saved when you turned on two-step sign-in. Each
          code works once.
        </p>
      </div>

      <div className={styles.field}>
        <div className={styles.labelRow}>
          <label htmlFor="recovery-code" className={styles.label}>
            Recovery code
          </label>
        </div>
        <div className={styles.input}>
          <input
            id="recovery-code"
            type="text"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="XXXX-XXXX-XXXX"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (error) setError(null);
            }}
            aria-describedby={error ? "recovery-error" : "recovery-hint"}
            aria-invalid={error ? true : undefined}
            autoFocus
            required
          />
        </div>
        {error ? (
          <p id="recovery-error" className={styles.error} role="alert">
            {error}
          </p>
        ) : (
          <p id="recovery-hint" className={styles.hint}>
            Letters and numbers, with or without the dashes.
          </p>
        )}
      </div>

      <button type="submit" className={styles.submit} disabled={loading}>
        Verify and sign in
      </button>

      <Notice>Used your last code? An owner can reset your two-step sign-in.</Notice>
    </form>
  );
}
