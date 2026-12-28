import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { ClientsWorkspace } from "@/components/erp/ClientsWorkspace";
import { getClients } from "@/lib/data";

export const metadata: Metadata = {
  title: "Clients — Legend Labs",
};

export default function ClientsPage() {
  return (
    <Suspense fallback={null}>
      <Clients />
    </Suspense>
  );
}

async function Clients() {
  const data = await getClients();
  if (!data) return <OwnersOnly title="Clients" />;
  return <ClientsWorkspace initial={data} />;
}
