import type { Metadata } from "next";
import { SpsemsMark } from "@/components/SpsemsMark";
import { NoAccessCard } from "@/components/auth/NoAccessCard";
import styles from "@/components/auth/NoAccessCard.module.css";

// Sample data: someone signed in who isn't on the SPSEMS team.
const signedInWithoutAccess = { email: "miriam.adebayo@kwasu.edu.ng" };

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
        {/* TODO: read the signed-in email from the session once auth exists. */}
        <NoAccessCard email={signedInWithoutAccess.email} />
      </main>
    </div>
  );
}
