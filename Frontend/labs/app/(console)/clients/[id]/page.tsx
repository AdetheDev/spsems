import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { ClientDetailWorkspace } from "@/components/erp/ClientDetailWorkspace";
import { ClientPortalManager } from "@/components/erp/ClientPortalManager";
import { getClientDetail, getClientPortalLinks } from "@/lib/data";

export const metadata: Metadata = {
  title: "Client — Legend Labs",
};

export default function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      {params.then(async ({ id }) => {
        const [data, portalLinks] = await Promise.all([
          getClientDetail(id),
          getClientPortalLinks(id).catch(() => null),
        ]);
        if (!data) return <OwnersOnly title="Client" />;
        return (
          <>
            <ClientDetailWorkspace initial={data} />
            {portalLinks ? (
              <div style={{ marginTop: 20 }}>
                <ClientPortalManager clientId={id} initial={portalLinks} />
              </div>
            ) : null}
          </>
        );
      })}
    </Suspense>
  );
}
