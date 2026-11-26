"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ChevronRightIcon } from "@/components/Icons";
import {
  currentUser,
  type Institution,
  type SupportRequest,
  type SupportStatus,
} from "@/lib/sample-data";
import styles from "./SupportRequestView.module.css";

type Props = { request: SupportRequest; institution: Institution };

export function SupportRequestView({ request, institution }: Props) {
  const [status, setStatus] = useState<SupportStatus>(request.status);
  const [assignedTo, setAssignedTo] = useState(request.assignedTo);
  const [messages, setMessages] = useState(request.messages);
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);

  const solved = status === "Solved";
  const assignedToMe = assignedTo === currentUser.name;

  // TODO: call the support API for assign, solve and reply once it exists.
  function assignToMe() {
    setAssignedTo(currentUser.name);
    if (status === "New") setStatus("Open");
  }

  function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = reply.trim();
    if (!body) {
      setReplyError("Write a reply before sending.");
      return;
    }
    setMessages((m) => [...m, { author: `${currentUser.name}, SPSEMS`, sentAt: "Just now", body }]);
    setReply("");
    setReplyError(null);
    if (status === "New") setStatus("Open");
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
            <span className={`${styles.pill} ${styles.pillSmall}`}>Sample data</span>
          </div>
          <p className={styles.subtitle}>
            From the {institution.shortName} project office, {request.openedAgo}.
          </p>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={`${styles.button} ${styles.secondary}`}
            onClick={assignToMe}
            disabled={assignedToMe || solved}
          >
            {assignedToMe ? "Assigned to you" : "Assign to me"}
          </button>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            onClick={() => setStatus("Solved")}
            disabled={solved}
          >
            {solved ? "Solved" : "Mark as solved"}
          </button>
        </div>
      </header>

      <div className={styles.row}>
        <section className={`${styles.card} ${styles.conversation}`} aria-labelledby="conversation">
          <h2 id="conversation" className={styles.cardHeader}>
            Conversation
          </h2>
          <div className={styles.thread}>
            <ol className={styles.messages}>
              {messages.map((m, i) => (
                <li key={i} className={styles.message}>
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
                <button type="submit" className={`${styles.button} ${styles.primary}`}>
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
