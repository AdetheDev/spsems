import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { RecoveryForm } from "@/components/auth/RecoveryForm";

export const metadata: Metadata = {
  title: "Recovery code — Legend Labs",
};

export default function RecoveryPage() {
  return (
    <AuthShell>
      <RecoveryForm />
    </AuthShell>
  );
}
