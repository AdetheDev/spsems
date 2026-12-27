import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StatusCard, StatusPage, statusStyles } from "@/components/auth/StatusCard";
import { safeNext } from "@/lib/api/client";

export const metadata: Metadata = {
  title: "Session ended — Legend Labs",
};

async function SessionEndedBody({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const params = await searchParams;
  const raw = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = safeNext(raw, "");
  const signInHref = nextPath ? `/sign-in?next=${encodeURIComponent(nextPath)}` : "/sign-in";

  return (
    <StatusPage>
      <StatusCard icon="clock" title="Session ended">
        <p className={statusStyles.body}>
          You were signed out after 30 minutes without activity, so the console never stays open
          on an unattended screen.
        </p>
        <div className={statusStyles.actions}>
          <Link href={signInHref} className={statusStyles.primaryLink}>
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

export default function SessionEndedPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return (
    <Suspense fallback={null}>
      <SessionEndedBody searchParams={searchParams} />
    </Suspense>
  );
}
