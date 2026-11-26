"use client";

import { useState, type FormEvent } from "react";
import styles from "./AuthForm.module.css";
import { BackLink, Notice } from "./AuthFormParts";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Enter your work email.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }
    setError(null);
    // TODO: request a reset link from the auth API once the Legend Labs backend endpoint exists.
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <BackLink href="/sign-in" />

      <div className={styles.heading}>
        <h1 className={styles.title}>Reset your password</h1>
        <p className={styles.subtitle}>
          Enter your work email and we&apos;ll send a reset link. It works once and ends after 30
          minutes.
        </p>
      </div>

      <div className={styles.field}>
        <div className={styles.labelRow}>
          <label htmlFor="email" className={styles.label}>
            Work email
          </label>
        </div>
        <div className={styles.input}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(null);
            }}
            aria-describedby={error ? "email-error" : undefined}
            aria-invalid={error ? true : undefined}
            autoFocus
            required
          />
        </div>
        {error ? (
          <p id="email-error" className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <button type="submit" className={styles.submit}>
        Send reset link
      </button>

      <Notice>
        No email after a few minutes? Check your spam folder, or ask an owner to reset your
        account.
      </Notice>
    </form>
  );
}
