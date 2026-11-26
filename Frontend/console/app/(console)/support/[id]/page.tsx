import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SupportRequestView } from "@/components/support/SupportRequestView";
import { getInstitution, getSupportRequest, supportRequests } from "@/lib/sample-data";

export function generateStaticParams() {
  return supportRequests.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: PageProps<"/support/[id]">): Promise<Metadata> {
  const request = getSupportRequest((await params).id);
  return { title: `${request?.subject ?? "Support request"} — SPSEMS Console` };
}

export default function SupportRequestPage({ params }: PageProps<"/support/[id]">) {
  return (
    <Suspense fallback={null}>
      {params.then(({ id }) => {
        const request = getSupportRequest(id);
        const institution = request && getInstitution(request.institutionId);
        if (!request || !institution) notFound();
        return <SupportRequestView request={request} institution={institution} />;
      })}
    </Suspense>
  );
}
