import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SpsemsMark } from "@/components/SpsemsMark";
import styles from "@/components/auth/NoAccessCard.module.css";

export const metadata: Metadata = { title: "You've been signed out — SPSEMS Console" };

// Only same-site paths, so the link can't be used to bounce people to another site.
function signInHref(next: string | string[] | undefined) {
  const path = Array.isArray(next) ? next[0] : next;
  return path && path.startsWith("/") && !path.startsWith("//")
    ? `/sign-in?next=${encodeURIComponent(path)}`
    : "/sign-in";
}

// Reached as /session-ended?next=/support/… so signing in again returns to that page.
export default function SessionEndedPage({ searchParams }: PageProps<"/session-ended">) {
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
            You&apos;ve been signed out
          </h1>
          <p className={styles.body}>
            Your console session ended after 30 minutes without activity. Sign in again to carry on
            where you were.
          </p>

          <div className={styles.actions}>
            <Suspense
              fallback={
                <Link href="/sign-in" className={styles.primary}>
                  Sign in again
                </Link>
              }
            >
              {searchParams.then((params) => (
                <Link href={signInHref(params.next)} className={styles.primary}>
                  Sign in again
                </Link>
              ))}
            </Suspense>
          </div>

          <p className={styles.note}>Changes you hadn&apos;t saved on the last page weren&apos;t kept.</p>
        </section>
      </main>
    </div>
  );
}
