import type { Metadata } from "next";
import { Suspense } from "react";
import { AuditLogView } from "@/components/audit/AuditLogView";
import { getAuditLog } from "@/lib/data";

export const metadata: Metadata = { title: "Audit log — SPSEMS Console" };

export default function AuditLogPage() {
  return (
    <Suspense fallback={null}>
      <AuditLog />
    </Suspense>
  );
}

async function AuditLog() {
  return <AuditLogView entries={await getAuditLog()} />;
}
