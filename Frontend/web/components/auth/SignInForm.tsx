"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { SIGN_UP_ROLES, roleFor } from "@/lib/accounts";
import { PasswordInput } from "./PasswordInput";
import styles from "./authForm.module.css";

/** E1a: shown after sign-up redirects here with ?created=1. */
function CreatedNote() {
  if (useSearchParams().get("created") !== "1") return null;
  return (
    <p className={styles.success} role="status">
      <Icon name="check" />
      Account created. Check your university email to confirm it, then sign in.
    </p>
  );
}

/** E1 / R1 sign in. ?created=1 shows the E1a "account created" note. */
export function SignInForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const id = String(data.get("identifier") ?? "");
    const password = String(data.get("password") ?? "");
    if (!id.trim() || !password) {
      setError("Enter your email, matric or staff number and your password.");
      return;
    }
    const role = roleFor(id);
    if (!role) {
      setError("We could not find that account. Check the spelling, or create an account below.");
      return;
    }
    router.push(`/${role}`);
  }

  return (
    <div className={styles.form}>
      <header className={styles.heading}>
        <h1 className={styles.title}>Sign in</h1>
        <p className={`${styles.subtitle} ${styles.desktopOnly}`}>
          Use your university email, matric number or staff number.
        </p>
      </header>

      <Suspense>
        <CreatedNote />
      </Suspense>

      <form className={styles.fields} onSubmit={onSubmit} noValidate>
        <div className={styles.field}>
          <label htmlFor="identifier" className={styles.label}>
            <span className={styles.desktopOnly}>Email, matric or staff number</span>
            <span className={styles.phoneOnly}>Email or matric number</span>
          </label>
          <input
            id="identifier"
            name="identifier"
            className={styles.input}
            autoComplete="username"
            defaultValue=""
            aria-describedby="identifier-help"
            aria-invalid={error ? true : undefined}
          />
          <p id="identifier-help" className={`${styles.help} ${styles.desktopOnly}`}>
            We work out your role from your account.
          </p>
        </div>

        <div className={styles.field}>
          <label htmlFor="password" className={styles.label}>
            Password
          </label>
          <PasswordInput id="password" name="password" autoComplete="current-password" />
        </div>

        <div className={styles.optionsRow}>
          <label className={styles.check}>
            <input type="checkbox" name="remember" />
            <span>
              Keep me signed in<span className={styles.desktopOnly}> on this device</span>
            </span>
          </label>
          <Link href="/forgot-password" className={styles.link}>
            Forgot password?
          </Link>
        </div>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <Button type="submit" block className={styles.bigButton}>
          Sign in
        </Button>
      </form>

      <div className={`${styles.divider} ${styles.desktopOnly}`}>or</div>

      <Button variant="secondary" block className={`${styles.bigButton} ${styles.onSheet}`} type="button">
        <span className={styles.desktopOnly}>Sign in with your university account</span>
        <span className={styles.phoneOnly}>Use your university account</span>
      </Button>

      <div className={`${styles.desktopOnly} ${styles.newAccount}`}>
        <p className={styles.label}>New to SPSEMS? Create an account as a:</p>
        <div className={styles.roleButtons}>
          {SIGN_UP_ROLES.map((r) => (
            <Link key={r.role} href={`/create-account/${r.role}`} className={styles.roleButton}>
              <Icon name={r.buttonIcon} size={18} />
              {r.label}
            </Link>
          ))}
        </div>
        <p className={styles.privacy}>
          We use your details only to run project supervision, under the Nigeria Data Protection
          Act 2023. Read the privacy notice.
        </p>
      </div>

      <p className={`${styles.newHere} ${styles.phoneOnly}`}>
        New here?{" "}
        <Link href="/create-account" className={styles.link}>
          Create an account
        </Link>
      </p>
    </div>
  );
}
