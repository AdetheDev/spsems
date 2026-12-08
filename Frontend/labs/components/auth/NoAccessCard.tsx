"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent, type MouseEvent } from "react";
import { api } from "@/lib/api/client";
import styles from "./AuthForm.module.css";
import own from "./NoAccessCard.module.css";
import { StatusCard, statusStyles } from "./StatusCard";

// The roles someone can ask for. Owners are only ever made by another owner.
const ROLES = [
  { value: "developer", label: "Developer: projects and staging" },
  { value: "admin", label: "Admin: production and team" },
];

export function NoAccessCard({ email }: { email?: string }) {
  const [role, setRole] = useState(ROLES[0].value);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    try {
      await api("/access-requests", { body: { role } });
      setStatus({ ok: true, text: "Request sent. An owner will review it." });
    } catch (err) {
      setStatus({ ok: false, text: err instanceof Error ? err.message : "Couldn't send the request." });
    } finally {
      setSending(false);
    }
  }

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    // Full page load on purpose: drops anything cached for the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/sign-in");
  }

  return (
    <StatusCard icon="lock" tone="danger" title="No access to the console yet">
      <p className={statusStyles.body}>
        You&apos;re signed in{email ? (
          <>
            {" "}as <strong className={own.email}>{email}</strong>
          </>
        ) : null}
        , but your account hasn&apos;t been given a console role. Ask for access and an owner will
        review it.
      </p>

      <form className={own.form} onSubmit={handleSubmit}>
        <div className={styles.field}>
          <div className={styles.labelRow}>
            <label htmlFor="role" className={styles.label}>
              Access you need
            </label>
          </div>
          <div className={own.select}>
            <select id="role" value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <span className={own.chevron} aria-hidden="true">
              <Image src="/icons/chevron-down.svg" alt="" width={10.35} height={5.85} />
            </span>
          </div>
        </div>

        <div className={statusStyles.actions}>
          <button type="submit" className={`${styles.submit} ${own.primary}`} disabled={sending || status?.ok}>
            Request access
          </button>
          <Link href="/sign-in" className={own.secondary} onClick={signOut}>
            Sign out
          </Link>
        </div>
        {status ? (
          <p className={status.ok ? statusStyles.body : styles.error} role={status.ok ? "status" : "alert"}>
            {status.text}
          </p>
        ) : null}
      </form>
    </StatusCard>
  );
}
