import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { VerifyForm } from "@/components/auth/VerifyForm";

export const metadata: Metadata = {
  title: "Verify — Legend Labs",
};

export default function VerifyPage() {
  return (
    <AuthShell>
      <VerifyForm />
    </AuthShell>
  );
}
