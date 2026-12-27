"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { api, pageAfterAuth, type AuthNext } from "@/lib/api/client";
import styles from "./AuthForm.module.css";
import { Notice } from "./AuthFormParts";
import own from "./CreateAccountForm.module.css";
import { OtpInput } from "./OtpInput";
import { PasswordInput } from "./PasswordInput";
import { RecoveryCodes } from "./RecoveryCodes";
import twoStepStyles from "./TwoStep.module.css";

type RegisterOptions = {
  workspaceName: string;
  allowedEmailDomain: string;
  requiresApproval: boolean;
};

type EnrollmentState = {
  factorId: string;
  qrCode: string;
  secret: string;
  name: string;
  email: string;
  pendingApproval: boolean;
};

export function CreateAccountForm() {
  const [options, setOptions] = useState<RegisterOptions | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);

  // Step 1 fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Step 2 (Authenticator TOTP) & Step 3 (Recovery Codes)
  const [enrollment, setEnrollment] = useState<EnrollmentState | null>(null);
  const [code, setCode] = useState("");
  const [copiedKey, setCopiedKey] = useState(false);
  const [result, setResult] = useState<{ codes: string[]; next: AuthNext } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    api<RegisterOptions>("/auth/register/options")
      .then((res) => {
        if (mounted) setOptions(res);
      })
      .catch(() => {
        if (mounted) setError("Couldn't load workspace onboarding settings. Refresh and try again.");
      })
      .finally(() => {
        if (mounted) setLoadingOptions(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedName.length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid work email address.");
      return;
    }
    if (options?.allowedEmailDomain) {
      const domain = trimmedEmail.split("@").pop() ?? "";
      if (domain !== options.allowedEmailDomain.toLowerCase()) {
        setError(`Use your @${options.allowedEmailDomain} work email address.`);
        return;
      }
    }
    if (password.length < 12) {
      setError("Use a password with at least 12 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setError(null);
    setBusy(true);
    try {
      const res = await api<EnrollmentState>("/auth/register", {
        body: {
          name: trimmedName,
          email: trimmedEmail,
          password,
        },
      });
      setEnrollment(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create your account. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollment) return;
    if (code.length !== 6) {
      setError("Enter all 6 digits from your authenticator app.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ recoveryCodes: string[]; next: AuthNext }>("/auth/two-step/enroll/verify", {
        body: { factorId: enrollment.factorId, code },
      });
      setResult({ codes: res.recoveryCodes, next: res.next });
    } catch (err) {
      setError(err instanceof Error ? err.message : "That 6-digit code didn't work. Check your authenticator app.");
    } finally {
      setBusy(false);
    }
  }

  async function copySecret() {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts.
    }
  }

  if (result) {
    return (
      <div className={styles.form}>
        <div className={own.stepper} aria-label="Onboarding progress">
          <span className={own.stepDone}>1. Details</span>
          <span className={own.stepDone}>2. Authenticator</span>
          <span className={own.stepActive}>3. Recovery</span>
        </div>
        <RecoveryCodes
          codes={result.codes}
          title="Save your recovery codes"
          onDone={() => window.location.assign(pageAfterAuth(result.next, "/no-access"))}
        />
      </div>
    );
  }

  if (enrollment) {
    return (
      <form className={styles.form} onSubmit={handleVerifyTotp} noValidate>
        <div className={own.stepper} aria-label="Onboarding progress">
          <span className={own.stepDone}>1. Details</span>
          <span className={own.stepActive}>2. Authenticator</span>
          <span className={own.step}>3. Recovery</span>
        </div>

        <div className={styles.heading}>
          <h1 className={styles.title}>Connect your authenticator app</h1>
          <p className={styles.subtitle}>
            Scan this QR code with Google Authenticator, Apple Passwords, 1Password, or Authy, then enter the 6-digit
            one-time code. An owner will approve your access request before you pick your teams.
          </p>
        </div>

        <div className={twoStepStyles.qr}>
          {/* Data URL returned by Supabase Auth TOTP enrollment */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={enrollment.qrCode} alt="QR code to scan with your authenticator app" width={180} height={180} />
          <div className={own.keyRow}>
            <span className={twoStepStyles.key}>{enrollment.secret}</span>
            <button type="button" className={own.copyBtn} onClick={() => void copySecret()}>
              {copiedKey ? "Copied" : "Copy key"}
            </button>
          </div>
        </div>

        <div className={styles.field}>
          <p id="onboard-otp-label" className={styles.label}>
            6-digit code from your authenticator app
          </p>
          <OtpInput
            value={code}
            onChange={(value) => {
              setCode(value);
              setError(null);
            }}
            labelledBy="onboard-otp-label"
            describedBy={error ? "onboard-otp-error" : undefined}
          />
          {error ? (
            <p id="onboard-otp-error" className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <button type="submit" className={styles.submit} disabled={busy || code.length !== 6}>
          {busy ? "Verifying…" : "Verify 6-digit code & continue"}
        </button>
      </form>
    );
  }

  return (
    <form className={`${styles.form} ${styles.formTight}`} onSubmit={handleRegister} noValidate>
      <div className={own.stepper} aria-label="Onboarding progress">
        <span className={own.stepActive}>1. Work account</span>
        <span className={own.step}>2. Authenticator</span>
        <span className={own.step}>3. Recovery</span>
      </div>

      <div className={styles.heading}>
        <h1 className={`${styles.title} ${styles.titleLarge}`}>Create your account</h1>
        <p className={styles.subtitle}>
          Register with your{" "}
          {options?.allowedEmailDomain ? `@${options.allowedEmailDomain}` : "company"} work email, set a
          12+ character password, and connect an authenticator app. An owner approves your workspace
          access before you pick your teams.
        </p>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.field}>
        <label htmlFor="full-name" className={styles.label}>
          Full name
        </label>
        <div className={styles.input}>
          <input
            id="full-name"
            type="text"
            autoComplete="name"
            placeholder="e.g. Tobi Adeyemi"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="work-email" className={styles.label}>
          Work email
        </label>
        <div className={styles.input}>
          <input
            id="work-email"
            type="email"
            autoComplete="email"
            placeholder={options?.allowedEmailDomain ? `you@${options.allowedEmailDomain}` : "you@company.com"}
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="new-password" className={styles.label}>
          Password
        </label>
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          placeholder="At least 12 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="confirm-password" className={styles.label}>
          Confirm password
        </label>
        <PasswordInput
          id="confirm-password"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
      </div>

      <button type="submit" className={styles.submit} disabled={busy || loadingOptions}>
        {busy ? "Setting up account…" : "Continue to authenticator setup"}
      </button>

      <p className={own.switchLink}>
        Already have an account? <Link href="/sign-in">Sign in</Link>
      </p>

      <Notice>
        Restricted to {options?.allowedEmailDomain ? `@${options.allowedEmailDomain}` : "company"} emails.
        Two-step verification and owner approval are required.
      </Notice>
    </form>
  );
}
