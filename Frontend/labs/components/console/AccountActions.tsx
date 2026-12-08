"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { OtpInput } from "@/components/auth/OtpInput";
import { api } from "@/lib/api/client";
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
  const { run, busy, error } = useAction();
  const [sent, setSent] = useState(false);
  return (
    <Card title="Password" id="password-heading">
      <p>
        To change your password, we email a link to <strong>{email}</strong>. Saving a new password signs you
        out everywhere.
      </p>
      {sent ? (
        <p className={ui.success} role="status">
          Check your email for the link.
        </p>
      ) : (
        <div className={f.row}>
          <button
            type="button"
            className={ui.secondaryButton}
            disabled={busy}
            onClick={async () => {
              if (await run(() => api("/auth/forgot-password", { body: { email } }), { refresh: false })) setSent(true);
            }}
          >
            {busy ? "Sending…" : "Email me a link"}
          </button>
        </div>
      )}
      {error ? <p className={f.error}>{error}</p> : null}
    </Card>
  );
}

function SessionsCard() {
  const { run, busy, error } = useAction();
  return (
    <Card title="Sessions" id="sessions-heading">
      <p>Lost a device, or signed in somewhere you shouldn&apos;t have? End every session, in Legend Labs and in the SPSEMS console.</p>
      <div className={f.row}>
        <button
          type="button"
          className={f.danger}
          disabled={busy}
          onClick={async () => {
            if (!window.confirm("Sign out of every device, including this one?")) return;
            const done = await run(() => api("/auth/sign-out-everywhere", { method: "POST" }).then(() => true), { refresh: false });
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            if (done) window.location.assign("/sign-in");
          }}
        >
          {busy ? "Signing out…" : "Sign out everywhere"}
        </button>
      </div>
      {error ? <p className={f.error}>{error}</p> : null}
    </Card>
  );
}
