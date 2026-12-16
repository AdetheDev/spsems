import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { TwoStepSetup } from "@/components/auth/TwoStepSetup";
import styles from "@/components/auth/auth.module.css";

export const metadata: Metadata = { title: "Turn on two-step sign-in — SPSEMS Console" };

export default function TwoStepSetupPage() {
  return (
    <div className={styles.page}>
      <AuthPanel title="Protect every university.">
        Console accounts can change every university on SPSEMS, so they need a code from your phone as
        well as your password.
      </AuthPanel>
      <main className={styles.main}>
        <TwoStepSetup />
      </main>
    </div>
  );
}
