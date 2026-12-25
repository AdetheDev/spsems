import type { Metadata } from "next";
import { SpsemsMark } from "@/components/SpsemsMark";
import { labsHref } from "@/lib/labs-url";
import styles from "@/components/auth/NoAccessCard.module.css";

export const metadata: Metadata = { title: "You've been signed out — SPSEMS Console" };

export default function SessionEndedPage() {
  return (
    <div className={`${styles.page} ${styles.muted}`}>
      <header className={styles.brand}>
        <SpsemsMark width={107} />
        <span className={styles.wordmark}>SPSEMS</span>
        <span className={styles.pill}>Console</span>
      </header>
      <main className={styles.main}>
        <section className={styles.card} aria-labelledby="session-title">
          <span className={`${styles.icon} ${styles.iconInfo}`} aria-hidden="true">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7.5V12l3 2" />
            </svg>
          </span>

          <h1 id="session-title" className={styles.title}>
            Your console session ended
          </h1>
          <p className={styles.body}>
            Sessions close after 30 minutes without activity. Reopen SPSEMS Console from Legend Labs
            to pick up where you left off.
          </p>

          <div className={styles.actions}>
            <a href={labsHref("/overview")} className={styles.primary}>
              Open from Legend Labs
            </a>
          </div>

          <p className={styles.note}>Changes you hadn&apos;t saved on the last page weren&apos;t kept.</p>
        </section>
      </main>
    </div>
  );
}
