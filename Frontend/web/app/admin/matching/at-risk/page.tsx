import type { Metadata } from "next";
import { AtRisk } from "@/components/admin/AtRisk";

export const metadata: Metadata = { title: "At-risk students · SPSEMS" };

/** L4 Admin / At-risk students (AP11 on phones). "Review" on the matching page's At-risk watch. */
export default function AtRiskPage() {
  return <AtRisk />;
}
