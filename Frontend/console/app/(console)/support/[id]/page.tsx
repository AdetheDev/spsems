import type { Metadata } from "next";
import { Suspense } from "react";
import { SupportRequestView } from "@/components/support/SupportRequestView";
import { getMe, getSupportRequest } from "@/lib/data";

export const metadata: Metadata = { title: "Support request — SPSEMS Console" };

export default function SupportRequestPage({ params }: PageProps<"/support/[id]">) {
  return (
    <Suspense fallback={null}>
      {params.then(async ({ id }) => {
        const [{ request, institution }, me] = await Promise.all([getSupportRequest(id), getMe()]);
        return <SupportRequestView request={request} institution={institution} me={me} />;
      })}
    </Suspense>
  );
}
