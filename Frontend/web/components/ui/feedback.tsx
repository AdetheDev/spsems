import type { ReactNode } from "react";
import { Icon } from "./Icon";
import styles from "./feedback.module.css";

export type ToastType = "success" | "error" | "offline";

const TOAST_ICON = { success: "check", error: "alert", offline: "offline" } as const;

/**
 * Confirms what changed, using the same verb as the action
 * ("Decision sent to Kenechi Uche"). Offline uses a neutral tone.
 * Place it in a fixed container; it animates in from above.
 */
export function Toast({ type = "success", children }: { type?: ToastType; children: ReactNode }) {
  return (
    <div className={`${styles.toast} ${styles[type]}`} role={type === "error" ? "alert" : "status"}>
      <span className={styles.bar} />
      <Icon name={TOAST_ICON[type]} />
      <span className={styles.message}>{children}</span>
    </div>
  );
}

/** A count computed from the records shown, never typed in. */
export function Metric({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className={styles.metric}>
      <span className={styles.metricLabel}>{label}</span>
      <span className={styles.metricValue}>{value}</span>
      {note && <span className={styles.metricNote}>{note}</span>}
    </div>
  );
}

/** Placeholder rows while a list loads on a slow connection. */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={styles.skeletonRow}>
          <span className={styles.skAvatar} />
          <span className={styles.skLines}>
            <span className={styles.skLine1} />
            <span className={styles.skLine2} />
          </span>
          <span className={styles.skAction} />
        </div>
      ))}
    </div>
  );
}

/**
 * Dark toast (C4c, C5b, C6b and the phone screens): ink background, a green
 * tick in a circle, a one-line title and a line on who has been told.
 */
export function DarkToast({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={styles.dark} role="status">
      <span className={styles.tick}>
        <Icon name="check" size={16} />
      </span>
      <span className={styles.darkCopy}>
        <span className={styles.darkTitle}>{title}</span>
        {children && <span className={styles.darkDetail}>{children}</span>}
      </span>
    </div>
  );
}

/**
 * Where toasts sit: top right on desktop (24 from the top, 32 from the edge);
 * on phones just above the tab bar or footer, 20 in from each side.
 */
export function ToastSpot({ children }: { children: ReactNode }) {
  return <div className={styles.spot}>{children}</div>;
}
