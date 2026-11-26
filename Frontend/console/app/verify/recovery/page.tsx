import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { RecoveryForm } from "@/components/auth/RecoveryForm";
import styles from "@/components/auth/auth.module.css";

export const metadata: Metadata = { title: "Use a recovery code — SPSEMS Console" };

export default function RecoveryPage() {
  return (
    <div className={styles.page}>
      <AuthPanel title="One more step.">
        Console accounts can change every university on SPSEMS, so they always need a code from
        your phone as well as your password.
      </AuthPanel>
      <main className={styles.main}>
        <RecoveryForm />
      </main>
    </div>
  );
}
