import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { LabsGateway } from "@/components/auth/LabsGateway";
import styles from "@/components/auth/auth.module.css";

export const metadata: Metadata = { title: "Access via Legend Labs — SPSEMS Console" };

export default function SignInPage() {
  return (
    <div className={styles.page}>
      <AuthPanel title="One entry point for every console.">
        SPSEMS Console is launched directly from Legend Labs so team access, roles and two-step
        verification stay in one place.
      </AuthPanel>
      <main className={styles.main}>
        <LabsGateway mode="access" />
      </main>
    </div>
  );
}
