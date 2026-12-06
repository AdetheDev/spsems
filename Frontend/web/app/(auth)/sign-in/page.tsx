import type { Metadata } from "next";
import { AuthShell, StoryList } from "@/components/auth/AuthShell";
import { SignInForm } from "@/components/auth/SignInForm";
import styles from "@/components/auth/authForm.module.css";

export const metadata: Metadata = { title: "Sign in · SPSEMS" };

export default function SignInPage() {
  return (
    <AuthShell
      headline="Every final-year project, from proposal to clearance."
      intro="Students see their next step. Supervisors see who has waited longest. The project office sees the whole cycle."
      aside={
        <>
          <StoryList items={["Proposal", "Supervision", "Final evaluation", "Clearance"]} />
          <p className={styles.sampleNote}>Sample institution. Your university&apos;s name and logo appear here.</p>
        </>
      }
    >
      <SignInForm />
    </AuthShell>
  );
}
