"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { OtpInput } from "@/components/ui/OtpInput";
import { api, ApiRequestError, sessionHomePath } from "@/lib/api/client";
import styles from "./VerifyForm.module.css";

export function VerifyForm({ institutionName }: { institutionName: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (code.length !== 6) {
      setError("Enter all 6 digits of your code.");
      return;
    }

    setLoading(true);
    try {
      const result = await api.verifyOtp(code);
      router.push(sessionHomePath(result.user.role));
    } catch (cause) {
      setError(
        cause instanceof ApiRequestError
          ? cause.message
          : "Unable to verify the code. Please try again.",
      );
      setLoading(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      await api.resendOtp();
      setNotice("A new code has been sent. It expires in 30 seconds.");
      setCode("");
    } catch (cause) {
      setError(
        cause instanceof ApiRequestError
          ? cause.message
          : "Unable to resend the code. Please try again.",
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form} noValidate>
      <Link href="/sign-in" className={styles.back}>
        <span aria-hidden="true">‹</span> Back
      </Link>

      <div className={styles.heading}>
        <h1>Enter your code</h1>
        <p>
          Open your authenticator app and use the 6-digit code for{" "}
          {institutionName}.
        </p>
      </div>

      {error ? <Alert id="verify-error">{error}</Alert> : null}
      {notice ? <Alert tone="info">{notice}</Alert> : null}

      <div className={styles.codeField}>
        <span className={styles.label} id="code-label">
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
          describedBy={error ? "verify-error" : undefined}
        />
        <p className={styles.hint}>The code changes every 30 seconds.</p>
      </div>

      <Button
        type="submit"
        fullWidth
        loading={loading}
        loadingText="Verifying…"
      >
        Verify and sign in
      </Button>

      <div className={styles.links}>
        <Button
          variant="link"
          onClick={handleResend}
          loading={resending}
          loadingText="Sending…"
        >
          Resend code
        </Button>
        <Link href="/recovery-code">Use a recovery code instead</Link>
      </div>

      <p className={styles.help}>
        Lost your phone? An administrator can reset your two-step sign-in.
      </p>
    </form>
  );
}
