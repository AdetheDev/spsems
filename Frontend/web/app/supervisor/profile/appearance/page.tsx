import type { Metadata } from "next";
import { AppearancePage } from "@/components/profile/AppearancePage";

export const metadata: Metadata = { title: "Appearance · SPSEMS" };

/** BA Supervisor / Appearance. */
export default function SupervisorAppearance() {
  return <AppearancePage role="supervisor" />;
}
