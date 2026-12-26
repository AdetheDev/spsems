"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, pageAfterAuth, type AuthNext } from "@/lib/api/client";
import { saveDeviceToken } from "@/lib/notifications";
import styles from "./AuthForm.module.css";
import { Notice } from "./AuthFormParts";
import { PasswordInput } from "./PasswordInput";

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
      const { next, deviceToken } = await api<{ next: AuthNext; deviceToken?: string | null }>("/auth/sign-in", {
        body: { email: email.trim(), password },
      });
      if (deviceToken) saveDeviceToken(deviceToken);
      // A full navigation, so every page renders with the new session.
      window.location.assign(pageAfterAuth(next, "/overview"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign you in. Try again.");
      setLoading(false);
    }
  }

  return (
    <form className={`${styles.form} ${styles.formTight}`} onSubmit={handleSubmit} noValidate>
      <div className={styles.heading}>
        <h1 className={`${styles.title} ${styles.titleLarge}`}>Team console</h1>
        <p className={styles.subtitle}>
          Sign in to manage projects, environments and who on the team can reach them.
        </p>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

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
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
      </div>

      <div className={styles.field}>
        <div className={styles.labelRow}>
          <label htmlFor="password" className={styles.label}>
            Password
          </label>
          <Link href="/forgot-password" className={styles.link}>
            Forgot password?
          </Link>
        </div>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>

      <button type="submit" className={styles.submit} disabled={loading}>
        {loading ? "Signing in…" : "Continue"}
      </button>

      <p style={{ textAlign: "center", fontSize: 13, color: "var(--color-text-muted)", margin: 0 }}>
        Not onboarded yet?{" "}
        <Link href="/create-account" className={styles.link}>
          Create your account
        </Link>
      </p>

      <Notice>For the Legend Labs team only. Every sign-in and change is logged.</Notice>
    </form>
  );
}
