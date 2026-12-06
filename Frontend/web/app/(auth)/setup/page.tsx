import type { Metadata } from "next";
import { Suspense } from "react";
import { SetupFlow, SetupFromUrl } from "@/components/auth/SetupFlow";

export const metadata: Metadata = { title: "Set up your institution · SPSEMS" };

/**
 * O1–O4 (desktop) and OM1–OM4 (phone): institution setup. Step 1 renders
 * straight away; the review-link parameters (?step, &edit) apply once read.
 */
export default function SetupPage() {
  return (
    <Suspense fallback={<SetupFlow />}>
      <SetupFromUrl />
    </Suspense>
  );
}
