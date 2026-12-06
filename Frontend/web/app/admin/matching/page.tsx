import type { Metadata } from "next";
import { Suspense } from "react";
import { SmartMatching, SmartMatchingFromUrl } from "@/components/admin/SmartMatching";

export const metadata: Metadata = { title: "Smart matching · SPSEMS" };

/** L1 Admin / Smart matching (AP7). ?state=training (L2 / AP8), ?state=suggestions (L3 / AP9). */
export default function MatchingPage() {
  return (
    <Suspense fallback={<SmartMatching />}>
      <SmartMatchingFromUrl />
    </Suspense>
  );
}
