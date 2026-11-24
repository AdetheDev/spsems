"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { api, ApiRequestError } from "@/lib/api/client";
import styles from "./SignInForm.module.css";

export function SignInForm({ institutionName }: { institutionName: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Enter your email and password to continue.");
      return;
    }

    setLoading(true);
    try {
      await api.signIn(email.trim(), password);
      router.push("/verify");
    } catch (cause) {
      setError(
        cause instanceof ApiRequestError
          ? cause.message
          : "Unable to sign in. Please try again.",
      );
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form} noValidate>
      <div className={styles.heading}>
        <h1>Sign in to SPSEMS</h1>
        <p>Sign in to manage final-year projects at {institutionName}.</p>
      </div>

      {error ? <Alert>{error}</Alert> : null}

      <TextField
        id="email"
        label="Work email"
        type="email"
        autoComplete="email"
        placeholder="you@university.edu"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />

      <TextField
        id="password"
        label="Password"
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
        labelTrailing={<Link href="/forgot-password">Forgot password?</Link>}
        trailing={
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        }
      />

      <Button
        type="submit"
        fullWidth
        loading={loading}
        loadingText="Signing in…"
      >
        Continue
      </Button>

      <p className={styles.notice}>
        <span className={styles.dot} aria-hidden="true" />
        Every sign-in is logged.
      </p>
    </form>
  );
}
