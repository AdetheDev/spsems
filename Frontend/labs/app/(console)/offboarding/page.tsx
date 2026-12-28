import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { OffboardingWorkspace } from "@/components/erp/OffboardingWorkspace";
import { getOffboarding } from "@/lib/data";

export const metadata: Metadata = {
  title: "Offboarding runbook — Legend Labs",
};

export default function OffboardingPage() {
  return (
    <Suspense fallback={null}>
      <Offboarding />
    </Suspense>
  );
}

async function Offboarding() {
  const data = await getOffboarding();
  if (!data) return <OwnersOnly title="Offboarding runbook" />;
  return <OffboardingWorkspace initial={data} />;
}
