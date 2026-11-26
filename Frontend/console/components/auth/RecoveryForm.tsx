"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BackIcon } from "@/components/Icons";
import styles from "./auth.module.css";

// Recovery codes look like K7QM-2XPA-91RT: 12 letters and numbers, dashes optional.
const normalize = (raw: string) => raw.replace(/[\s-]/g, "").toUpperCase();

export function RecoveryForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = normalize(code);
    if (!clean) {
      setError("Enter one of your recovery codes.");
      return;
    }
    if (!/^[A-Z0-9]{12}$/.test(clean)) {
      setError("That doesn't look like a recovery code. Check it and try again.");
      return;
    }
    setError(null);
    setLoading(true);
    // TODO: send `clean` to the auth API; show its error and clear loading on failure.
    router.push("/");
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <Link href="/verify" className={styles.back}>
        <BackIcon />
        Back
      </Link>

      <div className={styles.heading}>
        <h1>Use a recovery code</h1>
        <p>
          Enter one of the recovery codes you saved when you turned on two-step sign-in. Each code
          works once.
        </p>
      </div>

      <div className={styles.textField}>
        <label htmlFor="recovery-code" className={styles.label}>
          Recovery code
        </label>
        <input
          id="recovery-code"
          className={styles.input}
          type="text"
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          value={code}
          disabled={loading}
          onChange={(e) => {
            setCode(e.target.value);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "recovery-error recovery-hint" : "recovery-hint"}
        />
        {error ? (
          <p id="recovery-error" className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <p id="recovery-hint" className={styles.fieldHint}>
          Letters and numbers, with or without the dashes.
        </p>
      </div>

      <button type="submit" className={styles.submit} disabled={loading}>
        {loading ? "Verifying…" : "Verify and sign in"}
      </button>

      <p className={styles.note}>
        Used your last code? Ask the SPSEMS team lead to reset your two-step sign-in.
      </p>
    </form>
  );
}
