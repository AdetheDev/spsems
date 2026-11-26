import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import styles from "@/components/auth/auth.module.css";

export const metadata: Metadata = { title: "Forgot your password? — SPSEMS Console" };

export default function ForgotPasswordPage() {
  return (
    <div className={`${styles.page} ${styles.muted}`}>
      <AuthPanel title="Reset your password.">
        We email a reset link to your SPSEMS team account. The link works once and ends after 30
        minutes.
      </AuthPanel>
      <main className={styles.main}>
        <ForgotPasswordForm />
      </main>
    </div>
  );
}
