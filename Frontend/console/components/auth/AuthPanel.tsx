import type { ReactNode } from "react";
import { LockIcon } from "@/components/Icons";
import { SpsemsMark } from "@/components/SpsemsMark";
import styles from "./AuthPanel.module.css";

type Props = { title: string; children: ReactNode };

/** The dark left panel on the sign-in screens. Each screen sets its own headline and text. */
export function AuthPanel({ title, children }: Props) {
  return (
    <aside className={styles.panel}>
      <div className={styles.brand}>
        <SpsemsMark width={107} />
        <span className={styles.wordmark}>SPSEMS</span>
        <span className={styles.pill}>Console</span>
      </div>

      <p className={styles.title}>{title}</p>
      <p className={styles.body}>{children}</p>

      <p className={styles.notice}>
        <LockIcon />
        For the SPSEMS team only. Every sign-in is logged.
      </p>
    </aside>
  );
}
