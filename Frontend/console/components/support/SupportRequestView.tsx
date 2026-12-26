"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ChevronRightIcon } from "@/components/Icons";
import { api, redirectForAuthError } from "@/lib/api/client";
import type { CurrentUser, Institution, SupportMessage, SupportRequest, SupportStatus } from "@/lib/types";
import styles from "./SupportRequestView.module.css";

type Props = { request: SupportRequest; institution: Institution; me: CurrentUser };

export function SupportRequestView({ request, institution, me }: Props) {
  const [status, setStatus] = useState<SupportStatus>(request.status);
  const [assignedTo, setAssignedTo] = useState(request.assignedTo);
  const [assignedToId, setAssignedToId] = useState(request.assignedToId);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [messages, setMessages] = useState(request.messages);
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);

  const solved = status === "Solved";
  const assignedToMe = assignedToId !== null && assignedToId === me.id;

  /** Runs one action against the API; shows its error unless the session needs attention. */
  async function run(action: () => Promise<void>, onError: (message: string) => void) {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      if (!redirectForAuthError(err)) onError(err instanceof Error ? err.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function assignToMe() {
    setActionError(null);
    void run(async () => {
      await api(`/support/${request.id}/assign`, { method: "POST" });
      setAssignedTo(me.name);
      setAssignedToId(me.id ?? null);
      if (status === "New") setStatus("Open");
    }, setActionError);
  }

  function markSolved() {
    setActionError(null);
    void run(async () => {
      await api(`/support/${request.id}/solve`, { method: "POST" });
      setStatus("Solved");
    }, setActionError);
  }

  function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = reply.trim();
    if (!body) {
      setReplyError("Write a reply before sending.");
      return;
    }
    setReplyError(null);
    void run(async () => {
      const { message } = await api<{ message: { id: string; authorName: string; body: string } }>(
        `/support/${request.id}/replies`,
        { body: { body } },
      );
      const sent: SupportMessage = { id: String(message.id), author: message.authorName, sentAt: "Just now", body: message.body };
      setMessages((m) => [...m, sent]);
      setReply("");
      if (status === "New") setStatus("Open");
    }, setReplyError);
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.title}>
          <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
            <Link href="/support">Support</Link>
            <ChevronRightIcon />
            <span aria-current="page">{request.subject}</span>
          </nav>
          <div className={styles.titleRow}>
            <h1>{request.subject}</h1>
            <StatusPill status={status} />
          </div>
          <p className={styles.subtitle}>
            From the {institution.shortName} project office, {request.openedAgo}.
          </p>
        </div>

        <div className={styles.actions}>
          <Link
            href={`/tasks?new=1&refKind=support&refId=${encodeURIComponent(request.id)}&refLabel=${encodeURIComponent(`${institution.shortName} · ${request.subject}`)}&title=${encodeURIComponent(`Follow up: ${request.subject}`)}`}
            className={`${styles.button} ${styles.secondary}`}
          >
            Create task
          </Link>
          <button
            type="button"
            className={`${styles.button} ${styles.secondary}`}
            onClick={assignToMe}
            disabled={assignedToMe || solved || busy}
          >
            {assignedToMe ? "Assigned to you" : "Assign to me"}
          </button>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            onClick={markSolved}
            disabled={solved || busy}
          >
            {solved ? "Solved" : "Mark as solved"}
          </button>
        </div>
      </header>

      {actionError ? (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      ) : null}

      <div className={styles.row}>
        <section className={`${styles.card} ${styles.conversation}`} aria-labelledby="conversation">
          <h2 id="conversation" className={styles.cardHeader}>
            Conversation
          </h2>
          <div className={styles.thread}>
            <ol className={styles.messages}>
              {messages.map((m) => (
                <li key={m.id} className={styles.message}>
                  <div className={styles.meta}>
                    <span className={styles.author}>{m.author}</span>
                    <span className={styles.time}>{m.sentAt}</span>
                  </div>
                  <p>{m.body}</p>
                </li>
              ))}
            </ol>

            <form className={styles.reply} onSubmit={sendReply} noValidate>
              <label htmlFor="reply" className={styles.label}>
                Reply
              </label>
              <textarea
                id="reply"
                className={styles.textarea}
                placeholder="Write a reply to the project office"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                aria-invalid={replyError ? true : undefined}
                aria-describedby={replyError ? "reply-error reply-hint" : "reply-hint"}
              />
              {replyError ? (
                <p id="reply-error" className={styles.error} role="alert">
                  {replyError}
                </p>
              ) : null}
              <div className={styles.replyActions}>
                <p id="reply-hint" className={styles.hint}>
                  Replies are emailed to the project office.
                </p>
                <button type="submit" className={`${styles.button} ${styles.primary}`} disabled={busy}>
                  Send reply
                </button>
              </div>
            </form>
          </div>
        </section>

        <section className={`${styles.card} ${styles.details}`} aria-labelledby="details">
          <h2 id="details" className={styles.cardHeader}>
            Details
          </h2>
          <dl className={styles.detailList}>
            <div className={styles.detail}>
              <dt>Institution</dt>
              <dd>
                <Link href={`/institutions/${institution.id}`} className={styles.link}>
                  {institution.name}
                </Link>
              </dd>
            </div>
            <div className={styles.detail}>
              <dt>Opened</dt>
              <dd>{request.openedAt}</dd>
            </div>
            <div className={styles.detail}>
              <dt>Status</dt>
              <dd>
                <StatusPill status={status} />
              </dd>
            </div>
            <div className={styles.detail}>
              <dt>Assigned to</dt>
              <dd>{assignedTo ? (assignedToMe ? `${assignedTo} (you)` : assignedTo) : "Nobody yet"}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: SupportStatus }) {
  return (
    <span className={`${styles.pill} ${status === "Solved" ? styles.pillSuccess : ""}`}>{status}</span>
  );
}
