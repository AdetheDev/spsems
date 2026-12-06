"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { DarkToast, ToastSpot } from "@/components/ui/feedback";
import { NO_TOPIC } from "@/lib/admin";
import styles from "./NoTopicGroups.module.css";

/** Small seeded generator, so a seed always gives the same groups (the seed is shown). */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], seed: number) {
  // The sample data is already in seed 7310's order (as in the C6 frame)
  if (seed === NO_TOPIC.seed) return items;
  const next = random(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Groups of 5; whoever is left over (fewer than 5) does an individual project. */
function arrange(seed: number) {
  const students = shuffle(NO_TOPIC.students, seed);
  const topics = seed === NO_TOPIC.seed ? NO_TOPIC.bank : shuffle(NO_TOPIC.bank, seed + 1);
  const groups: string[][] = [];
  for (let i = 0; i + 5 <= students.length; i += 5) groups.push(students.slice(i, i + 5));
  const singles = students.slice(groups.length * 5).map((s) => [s]);
  return [...groups, ...singles].map((members, i) => ({ members, topic: topics[i % topics.length] }));
}

/** Review link: ?state=confirmed shows C6b. */
export function NoTopicGroupsFromUrl() {
  const state = useSearchParams().get("state");
  return <NoTopicGroups key={state ?? ""} startConfirmed={state === "confirmed"} />;
}

/**
 * C6 Admin / Students without a topic: random groups and a topic from a
 * lecturer's bank. C6b: confirmed, the buttons go and a green chip records it.
 */
export function NoTopicGroups({ startConfirmed = false }: { startConfirmed?: boolean }) {
  const [seed, setSeed] = useState(NO_TOPIC.seed);
  const [confirmed, setConfirmed] = useState(startConfirmed);
  const [toast, setToast] = useState(startConfirmed);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(false), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const cards = arrange(seed);
  const groups = cards.filter((c) => c.members.length > 1).length;
  const singles = cards.length - groups;
  const supervisors = new Set(cards.map((c) => c.topic.supervisor)).size;

  return (
    <>
      {toast && (
        <ToastSpot>
          <DarkToast title="Groups and topics confirmed">
            {NO_TOPIC.students.length} students and {supervisors} supervisors were told by SMS and email.
          </DarkToast>
        </ToastSpot>
      )}

      <header className={`${styles.head} ${confirmed ? styles.headDone : ""}`}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Students without a topic</h1>
          <p className={styles.lede}>
            The topic window closed on {NO_TOPIC.closed} and {NO_TOPIC.students.length} students did not send a topic.
            SPSEMS put them in random groups of up to 5. Anyone left over does an individual project. Each group gets
            a topic from a lecturer&rsquo;s topic bank, and that lecturer supervises it.
          </p>
        </div>
        {!confirmed && (
          <>
            <Button variant="secondary" size="lg" onClick={() => setSeed((s) => s + 97)}>
              Shuffle again
            </Button>
            <Button
              size="lg"
              onClick={() => {
                setConfirmed(true);
                setToast(true);
              }}
            >
              Confirm and notify
            </Button>
          </>
        )}
      </header>

      <ul className={styles.chips} aria-label="About this arrangement">
        <li className={styles.chip}>Seed {seed}</li>
        <li className={`${styles.chip} ${styles.accent}`}>
          {groups} groups of 5
        </li>
        <li className={`${styles.chip} ${styles.accent}`}>
          {singles} individual project{singles === 1 ? "" : "s"}
        </li>
        {confirmed && (
          <li className={`${styles.chip} ${styles.done}`}>
            <span className={styles.dot} />
            Confirmed {NO_TOPIC.closed}, students notified
          </li>
        )}
      </ul>

      <ul className={styles.grid}>
        {cards.map((c, i) => {
          const group = c.members.length > 1;
          return (
            <li key={c.members.join()} className={styles.card}>
              <div className={styles.cardHead}>
                <h2 className={styles.label}>
                  {group ? `Group ${i + 1}, ${c.members.length} students` : "Individual project"}
                </h2>
                <span className={styles.chip}>From the topic bank</span>
              </div>
              <p className={styles.topic}>{c.topic.title}</p>
              <p className={styles.sup}>
                <Icon name="people" size={16} />
                Supervisor: {c.topic.supervisor}, who set this topic
              </p>
              <p className={styles.members}>{c.members.join(", ")}</p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
