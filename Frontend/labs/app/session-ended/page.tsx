import type { Metadata } from "next";
import Link from "next/link";
import { StatusCard, StatusPage, statusStyles } from "@/components/auth/StatusCard";

export const metadata: Metadata = {
  title: "Session ended — Legend Labs",
};

export default function SessionEndedPage() {
  return (
    <StatusPage>
      <StatusCard icon="clock" title="Session ended">
        <p className={statusStyles.body}>
          You were signed out after 30 minutes without activity, so the console never stays open
          on an unattended screen.
        </p>
        <div className={statusStyles.actions}>
          <Link href="/sign-in" className={statusStyles.primaryLink}>
            Sign in again
          </Link>
        </div>
        <p className={statusStyles.footnote}>
          Changes you hadn&apos;t saved on the last page weren&apos;t kept.
        </p>
      </StatusCard>
    </StatusPage>
  );
}
