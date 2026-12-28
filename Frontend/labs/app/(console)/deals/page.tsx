import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { DealsWorkspace } from "@/components/erp/DealsWorkspace";
import { getDeals } from "@/lib/data";

export const metadata: Metadata = {
  title: "Deals — Legend Labs",
};

export default function DealsPage() {
  return (
    <Suspense fallback={null}>
      <Deals />
    </Suspense>
  );
}

async function Deals() {
  const data = await getDeals();
  if (!data) return <OwnersOnly title="Deals & pipeline" />;
  return <DealsWorkspace initial={data} />;
}
