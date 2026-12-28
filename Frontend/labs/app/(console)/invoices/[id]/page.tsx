import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { InvoicePrintView } from "@/components/erp/InvoicePrintView";
import { getInvoiceDetail } from "@/lib/data";

export const metadata: Metadata = {
  title: "Invoice — Legend Labs",
};

export default function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      {params.then(async ({ id }) => {
        const data = await getInvoiceDetail(id);
        if (!data) return <OwnersOnly title="Invoice" />;
        return <InvoicePrintView initial={data} />;
      })}
    </Suspense>
  );
}
