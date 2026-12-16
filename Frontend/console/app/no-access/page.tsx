import type { Metadata } from "next";
import { Suspense } from "react";
import { SpsemsMark } from "@/components/SpsemsMark";
import { NoAccessCard } from "@/components/auth/NoAccessCard";
import { serverGet } from "@/lib/api/server";
import styles from "@/components/auth/NoAccessCard.module.css";

export const metadata: Metadata = { title: "No console access — SPSEMS Console" };

export default function NoAccessPage() {
  return (
    <div className={styles.page}>
      <header className={styles.brand}>
        <SpsemsMark width={107} />
        <span className={styles.wordmark}>SPSEMS</span>
        <span className={styles.pill}>Console</span>
      </header>
      <main className={styles.main}>
        <Suspense fallback={null}>
          <SignedInCard />
        </Suspense>
      </main>
    </div>
  );
}

/** The signed-in email comes from the session, never from the URL. */
async function SignedInCard() {
  const { email } = await serverGet<{ email: string }>("/auth/session");
  return <NoAccessCard email={email} />;
}
