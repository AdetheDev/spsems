import type { Metadata } from "next";
import { Suspense } from "react";
import { NoAccessCard } from "@/components/auth/NoAccessCard";
import { StatusPage } from "@/components/auth/StatusCard";

export const metadata: Metadata = {
  title: "No access — Legend Labs",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// TODO: read the signed-in email from the session once auth exists, not from ?email=.
async function NoAccessContent({ searchParams }: { searchParams: SearchParams }) {
  const { email } = await searchParams;
  return <NoAccessCard email={typeof email === "string" ? email : undefined} />;
}

export default function NoAccessPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <StatusPage>
      <Suspense fallback={<NoAccessCard />}>
        <NoAccessContent searchParams={searchParams} />
      </Suspense>
    </StatusPage>
  );
}
