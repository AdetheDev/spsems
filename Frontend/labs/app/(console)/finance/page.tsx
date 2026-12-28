import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { FinancePnlWorkspace } from "@/components/erp/FinancePnlWorkspace";
import { getFinancePnl } from "@/lib/data";

export const metadata: Metadata = {
  title: "Project P&L & rate cards — Legend Labs",
};

export default function FinancePage() {
  return (
    <Suspense fallback={null}>
      <Finance />
    </Suspense>
  );
}

async function Finance() {
  const data = await getFinancePnl();
  if (!data) return <OwnersOnly title="Project P&L & rate cards" />;
  return <FinancePnlWorkspace initial={data} />;
}
