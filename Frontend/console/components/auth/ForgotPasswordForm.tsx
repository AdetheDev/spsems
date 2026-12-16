"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BackIcon } from "@/components/Icons";
import { api } from "@/lib/api/client";
import styles from "./auth.module.css";

const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = email.trim();
    if (!value) {
      setError("Enter your work email.");
      return;
    }
    if (!looksLikeEmail(value)) {
      setError("Enter a full email address, like name@example.com.");
      return;
    }
    setError(null);
    try {
      // The backend answers the same whether or not the account exists, so the form can't be
      // used to find out who has one.
      await api("/auth/forgot-password", { body: { email: value } });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the link. Try again.");
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <Link href="/sign-in" className={styles.back}>
        <BackIcon />
        Back
      </Link>

      <div className={styles.heading}>
        <h1>Forgot your password?</h1>
        <p>Enter your work email and we&apos;ll send you a link to set a new one.</p>
      </div>

      <div className={styles.textField}>
        <label htmlFor="email" className={styles.label}>
          Work email
        </label>
        <input
          id="email"
          className={styles.input}
          type="email"
          autoComplete="email"
          spellCheck={false}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError(null);
            setSent(false);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "email-error" : undefined}
        />
        {error ? (
          <p id="email-error" className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <button type="submit" className={styles.submit}>
        Send reset link
      </button>

      <p className={styles.note} role="status">
        {sent
          ? `If ${email.trim()} has a SPSEMS team account, a reset link is on its way.`
          : "No email after a few minutes? Check your spam folder, or ask the SPSEMS team lead to reset your account."}
      </p>
    </form>
  );
}
