import type { Metadata } from "next";
import { AuditLogView } from "@/components/console/AuditLogView";
import { auditLog } from "@/lib/sample-data";

export const metadata: Metadata = {
  title: "Audit log — Legend Labs",
};

export default function AuditLogPage() {
  return <AuditLogView entries={auditLog} />;
}
