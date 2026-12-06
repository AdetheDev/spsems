"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { DarkToast, ToastSpot } from "@/components/ui/feedback";
import { PENDING_TOPICS } from "@/lib/admin";
import { shortName } from "./AssignDialog";
import styles from "./TopicApproval.module.css";

/** Review link: ?state=approved shows C5b (the open topic approved and matched). */
export function TopicApprovalFromUrl() {
  const state = useSearchParams().get("state");
  return <TopicApproval key={state ?? ""} startApproved={state === "approved"} />;
}

/**
 * C5 Admin / Topics to approve: tick topics to approve in bulk, or open one
 * to see the problem and the engine's supervisor match. C5b: after "Approve
 * and match" the topic leaves the list and the right card confirms the match.
 */
export function TopicApproval({ startApproved = false }: { startApproved?: boolean }) {
  const first = PENDING_TOPICS[0];
  const [approved, setApproved] = useState<string[]>(startApproved ? [first.id] : []);
  const [open, setOpen] = useState<string | null>(startApproved ? null : first.id);
  const [justMatched, setJustMatched] = useState<string | null>(startApproved ? first.id : null);
  const [selected, setSelected] = useState<string[]>(["t2", "t3", "t4"]);
  const [note, setNote] = useState(first.detail!.note);
  const [toast, setToast] = useState(startApproved);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(false), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const waiting = PENDING_TOPICS.filter((t) => !approved.includes(t.id));
  const openTopic = waiting.find((t) => t.id === open);
  const matched = PENDING_TOPICS.find((t) => t.id === justMatched);
  // The frame reads "Approve 4 selected" with three ticked: the count includes the open topic
  const count = selected.length + (openTopic ? 1 : 0);

  function approveOpen() {
    if (!openTopic) return;
    setApproved((a) => [...a, openTopic.id]);
    setSelected((s) => s.filter((id) => id !== openTopic.id));
    setJustMatched(openTopic.id);
    setOpen(null);
    setToast(true);
  }

  return (
    <>
      {toast && matched?.detail && (
        <ToastSpot>
          <DarkToast title={`Topic approved, ${shortName(matched.detail.match.name)} matched`}>
            Matched on {matched.detail.match.reason} ({matched.detail.match.score}).
          </DarkToast>
        </ToastSpot>
      )}

      <header className={styles.head}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Topics to approve</h1>
          <p className={styles.lede}>
            When you approve a topic, the matching engine assigns a supervisor whose expertise fits it.
            Low-confidence matches go to Smart matching for you to choose. Topics close 17 Oct.
          </p>
        </div>
        <Button variant="quiet" size="lg" href="/admin/topics/without">
          Students without a topic
        </Button>
        <Button variant="secondary" size="lg" disabled={!count}>
          Approve {count} selected
        </Button>
      </header>

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="waiting-title">
          <h2 id="waiting-title" className={styles.cardTitle}>
            {waiting.length} waiting
          </h2>
          <p className={styles.lede}>Individual and group topics, oldest first</p>
          <ul className={styles.list}>
            {waiting.map((t) => {
              const ticked = selected.includes(t.id);
              return (
                <li key={t.id} className={`${styles.row} ${open === t.id ? styles.open : ""}`}>
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={ticked}
                      onChange={() =>
                        setSelected((s) => (ticked ? s.filter((id) => id !== t.id) : [...s, t.id]))
                      }
                      aria-label={`Select ${t.title}`}
                    />
                    <span className={styles.box} aria-hidden="true">
                      <Icon name="check" size={14} />
                    </span>
                  </label>
                  <button
                    type="button"
                    className={styles.rowButton}
                    onClick={() => {
                      setOpen(t.id);
                      setJustMatched(null);
                      setNote(t.detail?.note ?? "");
                    }}
                    aria-expanded={open === t.id}
                  >
                    <span className={styles.copy}>
                      <span className={styles.name}>{t.title}</span>
                      <span className={styles.caption}>
                        {t.who}. Sent {t.sent}
                      </span>
                    </span>
                    <span className={styles.chip}>{t.area}</span>
                    <Icon name="chevron" size={16} className={styles.chevron} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className={`${styles.card} ${styles.detail}`} aria-live="polite">
          {openTopic ? (
            <TopicDetail topic={openTopic} note={note} onNote={setNote} onApprove={approveOpen} />
          ) : matched?.detail ? (
            <>
              <h2 className={styles.cardTitle}>Approved and matched</h2>
              <p className={styles.lede}>
                {matched.title}. {matched.detail.told}
              </p>
              <MatchBox match={matched.detail.match} done />
              <p className={styles.lede}>
                Proposal is now open for the group. {shortName(matched.detail.match.name)} was told and can see the
                topic in her student list.
              </p>
            </>
          ) : (
            <p className={styles.lede}>Choose a topic to see its problem statement and match.</p>
          )}
        </aside>
      </div>
    </>
  );
}

function TopicDetail({
  topic,
  note,
  onNote,
  onApprove,
}: {
  topic: (typeof PENDING_TOPICS)[number];
  note: string;
  onNote: (v: string) => void;
  onApprove: () => void;
}) {
  const d = topic.detail;
  return (
    <>
      <h2 className={styles.cardTitle}>{topic.title}</h2>
      <p className={styles.lede}>{d?.people ?? `${topic.who}. Sent ${topic.sent}.`}</p>
      {d && (
        <>
          <p className={styles.label}>Problem</p>
          <p>{d.problem}</p>
          <MatchBox match={d.match} />
        </>
      )}
      <label className={styles.field}>
        <span className={styles.fieldLabel}>Note to the group (optional)</span>
        <input className={styles.input} value={note} onChange={(e) => onNote(e.target.value)} />
      </label>
      <Button size="lg" block onClick={onApprove} disabled={!d}>
        Approve and match
      </Button>
      <Button variant="quiet" size="lg" block>
        Ask for changes
      </Button>
    </>
  );
}

function MatchBox({
  match,
  done = false,
}: {
  match: { initials: string; name: string; reason: string; score: string; load: string };
  done?: boolean;
}) {
  const reason = match.reason[0].toUpperCase() + match.reason.slice(1);
  return (
    <div className={`${styles.match} ${done ? styles.matchDone : ""}`}>
      <span className={styles.avatar} aria-hidden="true">
        {match.initials}
      </span>
      <span className={styles.matchCopy}>
        <span className={styles.matchName}>{match.name}</span>
        <span className={styles.caption}>
          {done ? "Assigned as supervisor" : "Likely match"}. {reason}. {match.load}.
        </span>
      </span>
      <span className={styles.score} aria-label={`Match score ${match.score}`}>
        {match.score}
      </span>
    </div>
  );
}
