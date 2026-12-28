import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { ClientDetailWorkspace } from "@/components/erp/ClientDetailWorkspace";
import { getClientDetail } from "@/lib/data";

export const metadata: Metadata = {
  title: "Client — Legend Labs",
};

export default function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      {params.then(async ({ id }) => {
        const data = await getClientDetail(id);
        if (!data) return <OwnersOnly title="Client" />;
        return <ClientDetailWorkspace initial={data} />;
      })}
    </Suspense>
  );
}
