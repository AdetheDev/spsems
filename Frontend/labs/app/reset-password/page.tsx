import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Set a new password — Legend Labs",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// The emailed link looks like /reset-password?token=…&email=…
// TODO: once the backend exists, look the email up from the token instead of trusting the URL.
async function ResetPasswordContent({ searchParams }: { searchParams: SearchParams }) {
  const { token, email } = await searchParams;
  return (
    <ResetPasswordForm
      token={typeof token === "string" ? token : undefined}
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
