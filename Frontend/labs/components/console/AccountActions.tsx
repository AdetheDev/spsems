"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import field from "@/components/auth/AuthForm.module.css";
import { OtpInput } from "@/components/auth/OtpInput";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { api } from "@/lib/api/client";
import { clearDeviceToken } from "@/lib/notifications";
import ui from "./console.module.css";
import f from "./forms.module.css";
import { useAction } from "./useAction";

type Props = { email: string; enrolled: boolean; recoveryCodesLeft: number };

/** Two-step sign-in, password and sessions, for the signed-in person. */
export function AccountActions({ email, enrolled, recoveryCodesLeft }: Props) {
  return (
    <>
      <TwoStepCard enrolled={enrolled} recoveryCodesLeft={recoveryCodesLeft} />
      <PasswordCard email={email} />
      <SessionsCard />
    </>
  );
}

function Card({ title, id, children, aside }: { title: string; id: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className={ui.card} aria-labelledby={id}>
      <div className={ui.cardHeader}>
        <h2 id={id} className={ui.cardTitle}>
          {title}
        </h2>
        {aside}
      </div>
      <div className={f.padded}>{children}</div>
    </section>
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

  const status = <span className={enrolled ? ui.success : ui.warning}>{enrolled ? "On" : "Off"}</span>;

  return (
    <Card title="Two-step sign-in" id="two-step-heading" aside={status}>
      {!enrolled ? (
        <>
          <p>You need it to deploy to production. It takes a minute with an authenticator app.</p>
          <div className={f.row}>
            <Link href="/two-step/setup?next=/account" className={ui.primaryButton}>
              Turn on two-step sign-in
            </Link>
          </div>
        </>
      ) : codes ? (
        <>
          <p>Your new recovery codes. Your old ones no longer work, and these aren&apos;t shown again.</p>
          <ul className={f.codes}>
            {codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className={f.row}>
            <button type="button" className={f.small} onClick={() => void navigator.clipboard.writeText(codes.join("\n"))}>
              Copy
            </button>
            <button type="button" className={f.small} onClick={() => setCodes(null)}>
              I&apos;ve saved them
            </button>
          </div>
        </>
      ) : open ? (
        <form className={f.padded} style={{ padding: 0 }} onSubmit={submit} noValidate>
          <p id="regen-label" className={f.hint}>
            Code from your authenticator app
          </p>
          <OtpInput value={code} onChange={setCode} labelledBy="regen-label" describedBy={error ? "regen-error" : undefined} />
          {error ? (
            <p id="regen-error" className={f.error} role="alert">
              {error}
            </p>
          ) : null}
          <div className={f.row}>
            <button type="submit" className={ui.primaryButton} disabled={busy}>
              {busy ? "Checking…" : "Make new codes"}
            </button>
            <button type="button" className={ui.secondaryButton} onClick={() => setOpen(false)}>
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
          <div className={f.row}>
            <button type="button" className={ui.secondaryButton} onClick={() => setOpen(true)}>
              Make new recovery codes
            </button>
          </div>
        </>
      )}
    </Card>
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

  const input = (id: string, label: string, value: string, set: (v: string) => void, autoComplete: string) => (
    <div className={field.field}>
      <label htmlFor={id} className={field.label}>
        {label}
      </label>
      <PasswordInput
        id={id}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => {
          set(e.target.value);
          setError(null);
          setChanged(false);
        }}
      />
    </div>
  );

  return (
    <Card title="Password" id="password-heading">
      <form className={f.padded} style={{ padding: 0 }} onSubmit={submit} noValidate>
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        {input("current-password", "Current password", current, setCurrent, "current-password")}
        {input("new-password", "New password", next, setNext, "new-password")}
        {input("confirm-password", "Confirm new password", confirm, setConfirm, "new-password")}
        <p className={f.hint}>At least 12 characters. Other devices are signed out; you stay signed in here.</p>
        {error ? (
          <p className={f.error} role="alert">
            {error}
          </p>
        ) : null}
        {changed ? (
          <p className={ui.success} role="status">
            Password changed.
          </p>
        ) : null}
        <div className={f.row}>
          <button type="submit" className={ui.primaryButton} disabled={busy}>
            {busy ? "Changing…" : "Change password"}
          </button>
        </div>
      </form>
      <p className={f.hint}>
        Forgot your current password?{" "}
        {sent ? (
          <span role="status">We&apos;ve emailed a link to {email}.</span>
        ) : (
          <button
            type="button"
            className={ui.textButton}
            disabled={reset.busy}
            onClick={async () => {
              if (await reset.run(() => api("/auth/forgot-password", { body: { email } }), { refresh: false })) setSent(true);
            }}
          >
            {reset.busy ? "Sending…" : "Email me a link instead"}
          </button>
        )}
      </p>
    </Card>
  );
}

function SessionsCard() {
  const { run, busy, error } = useAction();
  return (
    <Card title="Sessions" id="sessions-heading">
      <p>Sign out of this device, or end every session in Legend Labs and SPSEMS Console if you lost a device.</p>
      <div className={f.row}>
        <button
          type="button"
          className={f.secondary}
          disabled={busy}
          onClick={async () => {
            const done = await run(() => api("/auth/sign-out", { method: "POST" }).then(() => true), { refresh: false });
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            if (done) window.location.assign("/");
          }}
        >
          {busy ? "Signing out…" : "Sign out (this device)"}
        </button>
        <button
          type="button"
          className={f.danger}
          disabled={busy}
          onClick={async () => {
            if (!window.confirm("Sign out of every device and unlink signed-out notifications?")) return;
            const done = await run(() => api("/auth/sign-out-everywhere", { method: "POST" }).then(() => true), { refresh: false });
            if (done) {
              clearDeviceToken();
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              window.location.assign("/");
            }
          }}
        >
          {busy ? "Signing out…" : "Sign out everywhere"}
        </button>
      </div>
      {error ? <p className={f.error}>{error}</p> : null}
    </Card>
  );
}
