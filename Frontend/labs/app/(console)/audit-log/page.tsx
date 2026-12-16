import type { Metadata } from "next";
import { Suspense } from "react";
import { AuditLogView } from "@/components/console/AuditLogView";
import { OwnersOnly } from "@/components/console/OwnersOnly";
import { getAuditLog } from "@/lib/data";

export const metadata: Metadata = {
  title: "Audit log — Legend Labs",
};

export default function AuditLogPage() {
  return (
    <Suspense fallback={null}>
      <AuditLog />
    </Suspense>
  );
}

async function AuditLog() {
  const entries = await getAuditLog();
  if (!entries) return <OwnersOnly title="Audit log" />;
  return <AuditLogView entries={entries} />;
}
