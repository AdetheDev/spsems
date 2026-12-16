"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, pageAfterAuth, type AuthNext } from "@/lib/api/client";
import styles from "./auth.module.css";
import { PasswordField } from "./PasswordField";

export function SignInForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your work email and password to continue.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const { next } = await api<{ next: AuthNext }>("/auth/sign-in", { body: { email: email.trim(), password } });
      // A full navigation, so every page renders with the new session.
      window.location.assign(pageAfterAuth(next, "/overview"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign you in. Try again.");
      setLoading(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.heading}>
        <h1>Sign in to the console</h1>
        <p>For the SPSEMS team that runs the platform for universities.</p>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.textField}>
        <label htmlFor="email" className={styles.label}>
          Work email
        </label>
        <input
          id="email"
          className={styles.input}
          type="email"
          autoComplete="email"
          value={email}
          disabled={loading}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <PasswordField id="password" label="Password" value={password} onChange={setPassword} autoComplete="current-password" />

      <button type="submit" className={styles.submit} disabled={loading}>
        {loading ? "Signing in…" : "Continue"}
      </button>

      <div className={styles.help}>
        <Link href="/forgot-password" className={styles.link}>
          Forgot your password?
        </Link>
        <p>On the Legend Labs team too? Open the console from the Legend Labs sidebar to skip this step.</p>
      </div>
    </form>
  );
}
