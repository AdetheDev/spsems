import type { ReactNode } from "react";
import { AuthShell } from "@/components/features/auth/AuthShell";
import { defaultInstitutionTheme } from "@/lib/auth/theme";

// Replace the seed theme with institution settings fetched for the current
// tenant once the onboarding endpoint is available.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AuthShell theme={defaultInstitutionTheme}>{children}</AuthShell>;
}
