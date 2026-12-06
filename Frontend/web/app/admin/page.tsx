import type { Metadata } from "next";
import { Suspense } from "react";
import { CycleOverview, CycleOverviewFromUrl } from "@/components/admin/CycleOverview";

export const metadata: Metadata = { title: "Cycle overview · SPSEMS" };

/** C1 Admin / Cycle overview (C1b after an assignment: /admin?state=assigned). */
export default function AdminHome() {
  return (
    <Suspense fallback={<CycleOverview />}>
      <CycleOverviewFromUrl />
    </Suspense>
  );
}
