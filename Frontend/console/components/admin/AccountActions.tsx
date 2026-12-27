"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { OtpInput } from "@/components/OtpInput";
import { PasswordField } from "@/components/auth/PasswordField";
import ui from "@/components/ui/ui.module.css";
import { useAction } from "@/components/ui/useAction";
import { api } from "@/lib/api/client";
import { clearDeviceToken } from "@/lib/notifications";
import { labsHref } from "@/lib/labs-url";

type Props = { email: string; enrolled: boolean; recoveryCodesLeft: number };

/** Two-step sign-in, password and sessions, for the signed-in person. */
export function AccountActions({ email, enrolled, recoveryCodesLeft }: Props) {
  return (
    <div className={ui.page}>
      <TwoStepCard enrolled={enrolled} recoveryCodesLeft={recoveryCodesLeft} />
      <PasswordCard email={email} />
      <SessionsCard />
    </div>
  );
}

function TwoStepCard({ enrolled, recoveryCodesLeft }: { enrolled: boolean; recoveryCodesLeft: number }) {
  const { run, busy, error, setError } = useAction();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== 6) {
      setError("Enter all 6 digits from your authenticator app.");
      return;
    }
    const res = await run(() => api<{ recoveryCodes: string[] }>("/auth/two-step/recovery-codes", { body: { code } }));
    if (res) {
      setCodes(res.recoveryCodes);
      setOpen(false);
      setCode("");
    }
  }

  return (
    <section className={ui.card} aria-labelledby="two-step-heading">
      <div className={ui.cardHeader}>
        <h2 id="two-step-heading" className={ui.cardTitle}>
          Two-step sign-in
        </h2>
        <span className={`${ui.pill} ${enrolled ? ui.pillSuccess : ui.pillWarning}`}>{enrolled ? "On" : "Off"}</span>
      </div>
      <div className={ui.padded}>
        {!enrolled ? (
          <>
            <p>Console accounts need a code from your phone at every sign-in.</p>
            <div className={ui.actions}>
              <Link href="/two-step/setup?next=/account" className={ui.button}>
                Turn on two-step sign-in
              </Link>
            </div>
          </>
        ) : codes ? (
          <div className={ui.secret} role="status">
            <span className={ui.label}>Your new recovery codes. Your old ones no longer work.</span>
            <ul className={ui.codeList}>
              {codes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <span className={ui.hint}>This is the only time they&apos;re shown. Keep them somewhere safe.</span>
            <div className={ui.actions}>
              <button
                type="button"
                className={`${ui.secondary} ${ui.small}`}
                onClick={() => void navigator.clipboard.writeText(codes.join("\n"))}
              >
                Copy
              </button>
              <button type="button" className={`${ui.secondary} ${ui.small}`} onClick={() => setCodes(null)}>
                I&apos;ve saved them
              </button>
            </div>
          </div>
        ) : open ? (
          <form className={ui.field} onSubmit={submit} noValidate>
            <span id="regen-label" className={ui.label}>
              Code from your authenticator app
            </span>
            <OtpInput value={code} onChange={setCode} disabled={busy} invalid={Boolean(error)} labelledBy="regen-label" />
            {error ? (
              <p className={ui.error} role="alert">
                {error}
              </p>
            ) : null}
            <div className={ui.actions}>
              <button type="submit" className={ui.button} disabled={busy}>
                {busy ? "Checking…" : "Make new codes"}
              </button>
              <button type="button" className={ui.secondary} onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <p>
              You have <strong>{recoveryCodesLeft}</strong> unused recovery code{recoveryCodesLeft === 1 ? "" : "s"}.
              {recoveryCodesLeft <= 3 ? " Make new ones before you run out." : ""}
            </p>
            <div className={ui.actions}>
              <button type="button" className={ui.secondary} onClick={() => setOpen(true)}>
                Make new recovery codes
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function PasswordCard({ email }: { email: string }) {
  const { run, busy, error, setError } = useAction();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [changed, setChanged] = useState(false);
  const reset = useAction();
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChanged(false);
    if (!current) return setError("Enter your current password.");
    if (next.length < 12) return setError("Use at least 12 characters for the new password.");
    if (next !== confirm) return setError("The new passwords don't match.");
    const done = await run(
      () => api("/auth/change-password", { body: { currentPassword: current, newPassword: next } }).then(() => true),
      { refresh: false },
    );
    if (done) {
      setCurrent("");
      setNext("");
      setConfirm("");
      setChanged(true);
    }
  }

  const onChange = (set: (v: string) => void) => (v: string) => {
    set(v);
    setError(null);
    setChanged(false);
  };

  return (
    <section className={ui.card} aria-labelledby="password-heading">
      <div className={ui.cardHeader}>
        <h2 id="password-heading" className={ui.cardTitle}>
          Password
        </h2>
      </div>
      <form className={ui.padded} onSubmit={submit} noValidate>
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <PasswordField id="current-password" label="Current password" value={current} onChange={onChange(setCurrent)} autoComplete="current-password" />
        <PasswordField id="new-password" label="New password" value={next} onChange={onChange(setNext)} autoComplete="new-password" />
        <PasswordField id="confirm-password" label="Confirm new password" value={confirm} onChange={onChange(setConfirm)} autoComplete="new-password" />
        <p className={ui.muted}>At least 12 characters. Other devices are signed out; you stay signed in here.</p>
        {error ? (
          <p className={ui.error} role="alert">
            {error}
          </p>
        ) : null}
        {changed ? (
          <p className={ui.success} role="status">
            Password changed.
          </p>
        ) : null}
        <div className={ui.actions}>
          <button type="submit" className={ui.button} disabled={busy}>
            {busy ? "Changing…" : "Change password"}
          </button>
        </div>
        <p className={ui.muted}>
          Forgot your current password?{" "}
          {sent ? (
            <span role="status">We&apos;ve emailed a link to {email}.</span>
          ) : (
            <button
              type="button"
              className={ui.link}
              disabled={reset.busy}
              onClick={async () => {
                if (await reset.run(() => api("/auth/forgot-password", { body: { email } }), { refresh: false })) setSent(true);
              }}
            >
              {reset.busy ? "Sending…" : "Email me a link instead"}
            </button>
          )}
        </p>
      </form>
    </section>
  );
}

function SessionsCard() {
  const { run, busy, error } = useAction();
  return (
    <section className={ui.card} aria-labelledby="sessions-heading">
      <div className={ui.cardHeader}>
        <h2 id="sessions-heading" className={ui.cardTitle}>
          Sessions
        </h2>
      </div>
      <div className={ui.padded}>
        <p>Sign out of this device, or end every session in the console and Legend Labs if you lost a device.</p>
        <div className={ui.actions}>
          <button
            type="button"
            className={ui.secondary}
            disabled={busy}
            onClick={async () => {
              const done = await run(() => api("/auth/sign-out", { method: "POST" }).then(() => true), { refresh: false });
              if (done) window.location.assign(labsHref("/"));
            }}
          >
            {busy ? "Signing out…" : "Sign out (this device)"}
          </button>
          <button
            type="button"
            className={ui.danger}
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Sign out of every device and unlink signed-out notifications?")) return;
              const done = await run(() => api("/auth/sign-out-everywhere", { method: "POST" }).then(() => true), { refresh: false });
              if (done) {
                clearDeviceToken();
                window.location.assign(labsHref("/"));
              }
            }}
          >
            {busy ? "Signing out…" : "Sign out everywhere"}
          </button>
        </div>
        {error ? <p className={ui.error}>{error}</p> : null}
      </div>
    </section>
  );
}
