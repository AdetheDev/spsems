import type { Metadata } from "next";
import { AuditLogView } from "@/components/audit/AuditLogView";
import { auditEntries } from "@/components/audit/sample-entries";

export const metadata: Metadata = { title: "Audit log — SPSEMS Console" };

export default function AuditLogPage() {
  // TODO: load entries from the API, newest first.
  return <AuditLogView entries={auditEntries} />;
}
