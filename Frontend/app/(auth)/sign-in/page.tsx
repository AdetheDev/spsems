import type { Metadata } from "next";
import { SignInForm } from "@/components/features/auth/SignInForm";
import { defaultInstitutionTheme } from "@/lib/auth/theme";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <SignInForm institutionName={defaultInstitutionTheme.institutionName} />
  );
}
