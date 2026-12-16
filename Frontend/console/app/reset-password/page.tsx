import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { ResetFromLink } from "@/components/auth/ResetFromLink";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import styles from "@/components/auth/auth.module.css";

export const metadata: Metadata = { title: "Set a new password — SPSEMS Console" };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

// The emailed link looks like /reset-password?type=recovery&token=…&email=… (or type=invite).
// Supabase's default emails put a session after the # instead; ResetFromLink handles those.
// The email is only shown, never trusted: the backend works out the account from the token.
export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <div className={`${styles.page} ${styles.muted}`}>
      <AuthPanel title="Choose a new password.">
        Saving it signs you out on every other device. Your two-step sign-in stays on.
      </AuthPanel>
      <main className={styles.main}>
        <Suspense fallback={null}>
          {searchParams.then((params) => {
            const token = first(params.token);
            return token ? (
              <ResetPasswordForm token={token} email={first(params.email)} type={first(params.type) === "invite" ? "invite" : "recovery"} />
            ) : (
              <ResetFromLink />
            );
          })}
        </Suspense>
      </main>
    </div>
  );
}
