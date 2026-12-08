"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import ui from "@/components/ui/ui.module.css";
import { useAction } from "@/components/ui/useAction";
import { api } from "@/lib/api/client";
import type { TeamRole } from "@/lib/types";

const ROLE_VALUE: Record<TeamRole, string> = { "Team lead": "team_lead", Support: "support" };

/** Team lead only: change a teammate's role or remove them. */
export function MemberActions({ id, name, role }: { id: string; name: string; role: TeamRole }) {
  const { run, busy, error } = useAction();
  return (
    <span className={ui.actions}>
      <label className={ui.srOnly} htmlFor={`role-${id}`}>
        Role for {name}
      </label>
      <select
        id={`role-${id}`}
        className={`${ui.select} ${ui.small}`}
        value={ROLE_VALUE[role]}
        disabled={busy}
        onChange={(e) => void run(() => api(`/team/${id}/role`, { body: { role: e.target.value } }))}
      >
        <option value="support">Support</option>
        <option value="team_lead">Team lead</option>
      </select>
      <button
        type="button"
        className={`${ui.danger} ${ui.small}`}
        disabled={busy}
        onClick={() => {
          if (window.confirm(`Remove ${name} from the team? They're signed out of the console at once.`))
            void run(() => api(`/team/${id}/remove`, { method: "POST" }));
        }}
      >
        Remove
      </button>
      {error ? <span className={ui.error}>{error}</span> : null}
    </span>
  );
}

type Waiting = { id: string; name: string; email: string; asked: string };

function Decision({ request }: { request: Waiting }) {
  const { run, busy, error } = useAction();
  const decide = (outcome: "approved" | "declined") =>
    void run(() => api(`/access-requests/${request.id}/decision`, { body: { outcome } }));
  return (
    <li>
      <span>
        <strong>{request.name}</strong> <span className={ui.muted}>{request.email}</span>
      </span>
      <span className={ui.muted}>Asked {request.asked.toLowerCase()}. Approving adds them as Support.</span>
      <span className={ui.actions}>
        <button type="button" className={`${ui.button} ${ui.small}`} disabled={busy} onClick={() => decide("approved")}>
          Approve
        </button>
        <button type="button" className={`${ui.secondary} ${ui.small}`} disabled={busy} onClick={() => decide("declined")}>
          Decline
        </button>
      </span>
      {error ? <span className={ui.error}>{error}</span> : null}
    </li>
  );
}

export function AccessRequestsPanel({ waiting }: { waiting: Waiting[] }) {
  return (
    <section className={ui.card} aria-labelledby="requests-heading">
      <div className={ui.cardHeader}>
        <h2 id="requests-heading" className={ui.cardTitle}>
          Access requests
        </h2>
      </div>
      {waiting.length ? (
        <ul className={ui.list}>
          {waiting.map((r) => (
            <Decision key={r.id} request={r} />
          ))}
        </ul>
      ) : (
        <p className={ui.empty}>Nobody is waiting for access.</p>
      )}
    </section>
  );
}

export function InviteForm() {
  const { run, busy, error, setError } = useAction();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("support");
  const [done, setDone] = useState<{ emailSent: boolean } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter their name and a valid email address.");
      return;
    }
    const res = await run(
      () => api<{ emailSent: boolean }>("/invites", { body: { name: name.trim(), email: email.trim(), role } }),
      { refresh: false },
    );
    if (res) setDone(res);
  }

  if (done) {
    return (
      <div className={`${ui.card} ${ui.form}`} role="status">
        <p>
          {done.emailSent
            ? `Invite sent to ${email.trim()}. The email has a link to set their password; they'll turn on two-step sign-in the first time they sign in.`
            : `${email.trim()} already had an account, so they're on the team now and can sign in with it.`}
        </p>
        <div className={ui.actions}>
          <Link href="/team" className={ui.button}>
            Back to team
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form className={`${ui.card} ${ui.form}`} onSubmit={submit} noValidate>
      <div className={ui.field}>
        <label htmlFor="invite-name" className={ui.label}>
          Name
        </label>
        <input id="invite-name" className={ui.input} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoFocus />
      </div>
      <div className={ui.field}>
        <label htmlFor="invite-email" className={ui.label}>
          Work email
        </label>
        <input
          id="invite-email"
          className={ui.input}
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className={ui.field}>
        <label htmlFor="invite-role" className={ui.label}>
          Role
        </label>
        <select id="invite-role" className={ui.select} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="support">Support: answers support requests</option>
          <option value="team_lead">Team lead: also institutions, setup codes and the team</option>
        </select>
      </div>
      {error ? (
        <p className={ui.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={ui.actions}>
        <button type="submit" className={ui.button} disabled={busy}>
          {busy ? "Sending…" : "Send invite"}
        </button>
        <Link href="/team" className={ui.secondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
