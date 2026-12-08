import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Set a new password — Legend Labs",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// The emailed link looks like /reset-password?type=recovery&token=…&email=… (or type=invite).
// The email is only shown, never trusted: the backend works out the account from the token.
async function ResetPasswordContent({ searchParams }: { searchParams: SearchParams }) {
  const { token, email, type } = await searchParams;
  return (
    <ResetPasswordForm
      token={typeof token === "string" ? token : undefined}
      type={type === "invite" ? "invite" : "recovery"}
      email={typeof email === "string" ? email : undefined}
    />
  );
}

export default function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthShell>
      <Suspense fallback={<ResetPasswordForm />}>
        <ResetPasswordContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
