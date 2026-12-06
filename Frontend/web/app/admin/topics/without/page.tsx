import type { Metadata } from "next";
import { Suspense } from "react";
import { NoTopicGroups, NoTopicGroupsFromUrl } from "@/components/admin/NoTopicGroups";

export const metadata: Metadata = { title: "Students without a topic · SPSEMS" };

/** C6 Admin / Students without a topic. ?state=confirmed shows C6b. */
export default function WithoutTopicPage() {
  return (
    <Suspense fallback={<NoTopicGroups />}>
      <NoTopicGroupsFromUrl />
    </Suspense>
  );
}
