import type { Metadata } from "next";
import { Suspense } from "react";
import { NoAccessCard } from "@/components/auth/NoAccessCard";
import { StatusPage } from "@/components/auth/StatusCard";
import { serverGet } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "No access — Legend Labs",
};

/** The signed-in email comes from the session, never from the URL. */
async function NoAccessContent() {
  const { email } = await serverGet<{ email: string }>("/auth/session");
  return <NoAccessCard email={email} />;
}

export default function NoAccessPage() {
  return (
    <StatusPage>
      <Suspense fallback={<NoAccessCard />}>
        <NoAccessContent />
      </Suspense>
    </StatusPage>
  );
}
