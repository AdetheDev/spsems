"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BackIcon } from "@/components/Icons";
import { OtpInput } from "@/components/OtpInput";
import { api, pageAfterAuth, type AuthNext } from "@/lib/api/client";
import { labsHref } from "@/lib/labs-url";
import styles from "./auth.module.css";

export function VerifyForm() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== 6) {
      setError("Enter all 6 digits of your code.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const { next } = await api<{ next: AuthNext }>("/auth/verify", { body: { code } });
      window.location.assign(pageAfterAuth(next, "/"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't check that code. Try again.");
      setLoading(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <a href={labsHref("/overview")} className={styles.back}>
        <BackIcon />
        Back to Legend Labs
      </a>

      <div className={styles.heading}>
        <h1>Enter your 6-digit code</h1>
        <p>Open your authenticator app and use the code for SPSEMS Console.</p>
      </div>

      <div className={styles.field}>
        <span id="code-label" className={styles.label}>
          Verification code
        </span>
        <OtpInput
          value={code}
          onChange={(value) => {
            setCode(value);
            setError(null);
          }}
          disabled={loading}
          invalid={Boolean(error)}
          labelledBy="code-label"
          describedBy={error ? "code-error code-hint" : "code-hint"}
        />
        {error ? (
          <p id="code-error" className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <p id="code-hint" className={styles.hint}>
          The code changes every 30 seconds.
        </p>
      </div>

      <button type="submit" className={styles.submit} disabled={loading}>
        {loading ? "Verifying…" : "Verify and sign in"}
      </button>

      <div className={styles.help}>
        <Link href="/verify/recovery" className={styles.link}>
          Use a recovery code instead
        </Link>
        <p>Lost your phone? Ask the SPSEMS team lead to reset your two-step sign-in.</p>
      </div>
    </form>
  );
}
