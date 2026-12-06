import type { Metadata } from "next";
import { CycleOverview, MATCHED } from "@/components/admin/CycleOverview";

export const metadata: Metadata = { title: "Cycle overview · SPSEMS" };

/** L5 Admin / Assignments approved: the overview after "Approve 5 selected" (AP10 on phones). */
export default function MatchingApprovedPage() {
  return <CycleOverview startAssigned={MATCHED} startToast matched />;
}
