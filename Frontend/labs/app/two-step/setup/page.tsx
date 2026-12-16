import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { TwoStepSetup } from "@/components/auth/TwoStepSetup";

export const metadata: Metadata = { title: "Turn on two-step sign-in — Legend Labs" };

export default function TwoStepSetupPage() {
  return (
    <AuthShell>
      <TwoStepSetup />
    </AuthShell>
  );
}
