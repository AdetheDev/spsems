import type { CSSProperties } from "react";
import { Icon } from "./Icon";
import styles from "./badges.module.css";

export type Status = "in-review" | "changes-requested" | "in-progress" | "approved" | "overdue" | "draft";

const STATUS: Record<Status, { label: string; cls: string }> = {
  "in-review": { label: "In review", cls: styles.review },
  "changes-requested": { label: "Changes requested", cls: styles.changes },
  "in-progress": { label: "In progress", cls: styles.progress },
  approved: { label: "Approved", cls: styles.approved },
  overdue: { label: "Overdue", cls: styles.overdue },
  draft: { label: "Draft", cls: styles.draft },
};

/** The single status vocabulary used across queues and records. */
export function StatusPill({ status, label }: { status: Status; label?: string }) {
  const s = STATUS[status];
  return (
    <span className={`${styles.pill} ${s.cls}`}>
      <span className={styles.dot} />
      {label ?? s.label}
    </span>
  );
}

/**
 * Waiting thresholds from the design (a hypothesis to test):
 * under 3 days is fresh, 3 to 6 days is due, 7 days or more is late.
 */
export function waitingLevel(days: number): "fresh" | "due" | "late" {
  if (days >= 7) return "late";
  if (days >= 3) return "due";
  return "fresh";
}

/** Shows how long a student has been waiting. Ranks the review queue. */
export function WaitingBadge({ days, label }: { days: number; label?: string }) {
  const level = waitingLevel(days);
  return (
    <span className={`${styles.waiting} ${styles[level]}`}>
      <Icon name="clock" size={16} />
      {label ?? (days === 1 ? "1 day waiting" : `${days} days waiting`)}
    </span>
  );
}

export type AvatarTone = "blue" | "green" | "amber" | "ink";

/** Initials only. Pass size for the larger account avatar (40px). */
export function Avatar({
  initials,
  tone = "blue",
  size,
}: {
  initials: string;
  tone?: AvatarTone;
  size?: number;
}) {
  const style: CSSProperties | undefined = size
    ? { width: size, height: size, font: "600 15px/22px var(--font-sans)" }
    : undefined;
  return (
    <span className={`${styles.avatar} ${styles[tone]}`} style={style} aria-hidden="true">
      {initials}
    </span>
  );
}
