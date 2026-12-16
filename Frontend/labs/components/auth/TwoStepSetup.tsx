"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, api, pageAfterAuth, redirectForAuthError, type AuthNext } from "@/lib/api/client";
import styles from "./AuthForm.module.css";
import { OtpInput } from "./OtpInput";
import { RecoveryCodes } from "./RecoveryCodes";
import own from "./TwoStep.module.css";

type Enrollment = { factorId: string; qrCode: string; secret: string };

/** Scan a QR code, confirm with a first code, then save the recovery codes (shown once). */
export function TwoStepSetup() {
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [alreadyOn, setAlreadyOn] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ codes: string[]; next: AuthNext } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // Starting twice would replace the first QR code (React runs effects twice in development).
    if (started.current) return;
    started.current = true;
    api<Enrollment>("/auth/two-step/enroll", { method: "POST" })
      .then(setEnrollment)
      .catch((err) => {
        if (err instanceof ApiError && err.code === "already_enrolled") setAlreadyOn(true);
        else if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't start setup.");
      });
  }, []);

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollment) return;
    if (code.length !== 6) {
      setError("Enter all 6 digits from your authenticator app.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api<{ recoveryCodes: string[]; next: AuthNext }>("/auth/two-step/enroll/verify", {
        body: { factorId: enrollment.factorId, code },
      });
      setResult({ codes: res.recoveryCodes, next: res.next });
    } catch (err) {
      if (!redirectForAuthError(err)) setError(err instanceof Error ? err.message : "Couldn't check that code.");
    } finally {
      setLoading(false);
    }
  }

  if (alreadyOn) {
    return (
      <div className={styles.form}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Two-step sign-in is already on</h1>
          <p className={styles.subtitle}>To move it to a new phone, use a recovery code when you next sign in.</p>
        </div>
        <a href={pageAfterAuth("done", "/overview")} className={styles.submit}>
          Continue
        </a>
      </div>
    );
  }

  if (result) {
    return (
      <RecoveryCodes
        codes={result.codes}
        title="Save your recovery codes"
        onDone={() => window.location.assign(pageAfterAuth(result.next, "/overview"))}
      />
    );
  }

  return (
    <form className={styles.form} onSubmit={confirm} noValidate>
      <div className={styles.heading}>
        <h1 className={styles.title}>Turn on two-step sign-in</h1>
        <p className={styles.subtitle}>
          Scan this code with an authenticator app, then enter the 6-digit code it shows. You need it to
          reach production.
        </p>
      </div>

      {enrollment ? (
        <div className={own.qr}>
          {/* A data: URL from Supabase, so next/image can't optimise it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={enrollment.qrCode} alt="QR code to scan with your authenticator app" width={180} height={180} />
          <p className={styles.hint}>
            Can&apos;t scan it? Enter this key instead: <span className={own.key}>{enrollment.secret}</span>
          </p>
        </div>
      ) : (
        <p className={styles.hint}>{error ? "" : "Preparing your code…"}</p>
      )}

      <div className={styles.field}>
        <p id="setup-code-label" className={styles.label}>
          Code from your app
        </p>
        <OtpInput
          value={code}
          onChange={(value) => {
            setCode(value);
            setError(null);
          }}
          labelledBy="setup-code-label"
          describedBy={error ? "setup-error" : undefined}
        />
        {error ? (
          <p id="setup-error" className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <button type="submit" className={styles.submit} disabled={loading || !enrollment}>
        {loading ? "Checking…" : "Turn on"}
      </button>
    </form>
  );
}
