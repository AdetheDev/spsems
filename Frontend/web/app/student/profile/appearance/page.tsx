import type { Metadata } from "next";
import { AppearancePage } from "@/components/profile/AppearancePage";

export const metadata: Metadata = { title: "Appearance · SPSEMS" };

/** R16 Student / Appearance (phone); desktop uses the BA layout. */
export default function StudentAppearance() {
  return <AppearancePage role="student" />;
}
