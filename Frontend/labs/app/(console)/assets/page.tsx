import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { AssetsWorkspace } from "@/components/erp/AssetsWorkspace";
import { getAssets } from "@/lib/data";

export const metadata: Metadata = {
  title: "Assets & licenses — Legend Labs",
};

export default function AssetsPage() {
  return (
    <Suspense fallback={null}>
      <Assets />
    </Suspense>
  );
}

async function Assets() {
  const data = await getAssets();
  if (!data) return <OwnersOnly title="Assets & licenses" />;
  return <AssetsWorkspace initial={data} />;
}
