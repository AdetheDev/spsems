import type { Metadata } from "next";
import { Suspense } from "react";
import { CapacityWorkspace } from "@/components/erp/CapacityWorkspace";
import { getCapacity } from "@/lib/data";

export const metadata: Metadata = {
  title: "Capacity & leave — Legend Labs",
};

export default function CapacityPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      {searchParams.then(async (sp) => {
        const start = typeof sp.start === "string" ? sp.start : undefined;
        const data = await getCapacity(start);
        return <CapacityWorkspace initial={data} />;
      })}
    </Suspense>
  );
}
