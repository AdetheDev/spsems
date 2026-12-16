import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { HandoffRedeem } from "@/components/auth/HandoffRedeem";
import styles from "@/components/auth/auth.module.css";

export const metadata: Metadata = { title: "Opening the console — SPSEMS Console", referrer: "no-referrer" };

export default function HandoffPage() {
  return (
    <div className={styles.page}>
      <AuthPanel title="One sign-in for both consoles.">
        You&apos;re signed in to Legend Labs, so you don&apos;t need to enter your password again.
      </AuthPanel>
      <main className={styles.main}>
        <HandoffRedeem />
      </main>
    </div>
  );
}
