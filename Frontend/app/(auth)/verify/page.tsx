import type { Metadata } from "next";
import { VerifyForm } from "@/components/features/auth/VerifyForm";
import { defaultInstitutionTheme } from "@/lib/auth/theme";

export const metadata: Metadata = { title: "Verify code" };

export default function VerifyPage() {
  return (
    <VerifyForm institutionName={defaultInstitutionTheme.institutionName} />
  );
}
