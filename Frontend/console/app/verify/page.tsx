import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { VerifyForm } from "@/components/auth/VerifyForm";
import styles from "@/components/auth/auth.module.css";

export const metadata: Metadata = { title: "Enter your code — SPSEMS Console" };

export default function VerifyPage() {
  return (
    <div className={styles.page}>
      <AuthPanel title="One more step.">
        Console accounts can change every university on SPSEMS, so they always need a code from
        your phone as well as your password.
      </AuthPanel>
      <main className={styles.main}>
        <VerifyForm />
      </main>
    </div>
  );
}
