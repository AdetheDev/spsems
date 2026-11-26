"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import styles from "./AuthForm.module.css";
import { Notice } from "./AuthFormParts";
import { PasswordInput } from "./PasswordInput";

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your work email and password to continue.");
      return;
    }
    setError(null);
    // TODO: call the auth API once the Legend Labs backend endpoint exists.
    router.push("/verify");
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

      <button type="submit" className={styles.submit}>
        Continue
      </button>

      <Notice>For the Legend Labs team only. Every sign-in and change is logged.</Notice>
    </form>
  );
}
