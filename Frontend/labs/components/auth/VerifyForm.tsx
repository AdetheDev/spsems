"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import styles from "./AuthForm.module.css";
import { BackLink } from "./AuthFormParts";
import { OtpInput } from "./OtpInput";
import own from "./VerifyForm.module.css";

const CODE_LENGTH = 6;

export function VerifyForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== CODE_LENGTH) {
      setError(`Enter all ${CODE_LENGTH} digits from your authenticator app.`);
      return;
    }
    setError(null);
    // TODO: verify the code against the auth API once the Legend Labs backend endpoint exists.
    router.push("/overview");
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <BackLink href="/sign-in" />

      <div className={styles.heading}>
        <h1 className={styles.title}>Enter your code</h1>
        <p className={styles.subtitle}>
          Open your authenticator app and use the 6-digit code for Legend Labs.
        </p>
      </div>

      <div className={own.code}>
        <p id="code-label" className={styles.label}>
          Verification code
        </p>
        <OtpInput
          length={CODE_LENGTH}
          value={code}
          onChange={(next) => {
            setCode(next);
            if (error) setError(null);
          }}
          labelledBy="code-label"
          describedBy={error ? "code-error" : "code-hint"}
        />
        {error ? (
          <p id="code-error" className={styles.error} role="alert">
            {error}
          </p>
        ) : (
          <p id="code-hint" className={own.codeHint}>
            The code changes every 30 seconds.
          </p>
        )}
      </div>

      <button type="submit" className={styles.submit}>
        Verify and sign in
      </button>

      <div className={own.help}>
        <Link href="/verify/recovery" className={own.recovery}>
          Use a recovery code instead
        </Link>
        <p>Lost your phone? An owner can reset your two-step sign-in.</p>
      </div>
    </form>
  );
}
