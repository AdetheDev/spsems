import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { LabsGateway } from "@/components/auth/LabsGateway";
import styles from "@/components/auth/auth.module.css";

export const metadata: Metadata = { title: "Manage password in Legend Labs — SPSEMS Console" };

export default function ForgotPasswordPage() {
  return (
    <div className={`${styles.page} ${styles.muted}`}>
      <AuthPanel title="Passwords live in Legend Labs.">
        Reset your password or update two-step verification on your Legend Labs account, then open
        any console from there.
      </AuthPanel>
      <main className={styles.main}>
        <LabsGateway mode="password" />
      </main>
    </div>
  );
}
