import type { Metadata } from "next";
import { Suspense } from "react";
import { TopicApproval, TopicApprovalFromUrl } from "@/components/admin/TopicApproval";

export const metadata: Metadata = { title: "Topics to approve · SPSEMS" };

/** C5 Admin / Topics to approve. ?state=approved shows C5b. */
export default function TopicsPage() {
  return (
    <Suspense fallback={<TopicApproval />}>
      <TopicApprovalFromUrl />
    </Suspense>
  );
}
