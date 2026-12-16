import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetFromLink } from "@/components/auth/ResetFromLink";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Set a new password — Legend Labs",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// The emailed link looks like /reset-password?type=recovery&token=…&email=… (or type=invite).
// Supabase's default emails put a session after the # instead; ResetFromLink handles those.
// The email is only shown, never trusted: the backend works out the account from the token.
async function ResetPasswordContent({ searchParams }: { searchParams: SearchParams }) {
  const { token, email, type } = await searchParams;
  if (typeof token !== "string" || !token) return <ResetFromLink />;
  return (
    <ResetPasswordForm
      token={token}
      type={type === "invite" ? "invite" : "recovery"}
      email={typeof email === "string" ? email : undefined}
    />
  );
}

export default function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthShell>
      <Suspense fallback={null}>
        <ResetPasswordContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
