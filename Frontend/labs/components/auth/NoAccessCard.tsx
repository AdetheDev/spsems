"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import styles from "./AuthForm.module.css";
import own from "./NoAccessCard.module.css";
import { StatusCard, statusStyles } from "./StatusCard";

// TODO: load the real list of console roles from the backend once it exists.
const ROLES = [
  { value: "developer", label: "Developer: projects and staging" },
  { value: "viewer", label: "Viewer: read-only" },
  { value: "admin", label: "Admin: production and team" },
];

export function NoAccessCard({ email }: { email?: string }) {
  const [role, setRole] = useState(ROLES[0].value);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // TODO: send the access request (`role`) to the backend once the endpoint exists.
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
          <button type="submit" className={`${styles.submit} ${own.primary}`}>
            Request access
          </button>
          {/* TODO: end the session server-side once auth exists; for now this just returns to sign-in. */}
          <Link href="/sign-in" className={own.secondary}>
            Sign out
          </Link>
        </div>
      </form>
    </StatusCard>
  );
}
