import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { InvoicesWorkspace } from "@/components/erp/InvoicesWorkspace";
import { getInvoices } from "@/lib/data";

export const metadata: Metadata = {
  title: "Invoices — Legend Labs",
};

export default function InvoicesPage() {
  return (
    <Suspense fallback={null}>
      <Invoices />
    </Suspense>
  );
}

async function Invoices() {
  const data = await getInvoices();
  if (!data) return <OwnersOnly title="Invoices" />;
  return <InvoicesWorkspace initial={data} />;
}
