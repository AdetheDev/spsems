import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { SignInForm } from "@/components/auth/SignInForm";
import styles from "@/components/auth/auth.module.css";

export const metadata: Metadata = { title: "Sign in — SPSEMS Console" };

export default function SignInPage() {
  return (
    <div className={styles.page}>
      <AuthPanel title="Run SPSEMS for every university.">
        Set up institutions, issue setup codes and answer support requests from project offices.
      </AuthPanel>
      <main className={styles.main}>
        <SignInForm />
      </main>
    </div>
  );
}
