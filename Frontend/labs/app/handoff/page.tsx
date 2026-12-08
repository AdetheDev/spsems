import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { HandoffRedeem } from "@/components/auth/HandoffRedeem";

export const metadata: Metadata = { title: "Opening Legend Labs — Legend Labs", referrer: "no-referrer" };

export default function HandoffPage() {
  return (
    <AuthShell>
      <HandoffRedeem />
    </AuthShell>
  );
}
