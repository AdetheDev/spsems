import type { Metadata } from "next";
import { ClearanceRecord } from "@/components/admin/ClearanceRecord";

export const metadata: Metadata = { title: "Clearance record · SPSEMS" };

/** C3 Admin / Clearance record (AP6 on phones). Opened from "View record" on the overview. */
export default function ClearancePage() {
  return <ClearanceRecord />;
}
