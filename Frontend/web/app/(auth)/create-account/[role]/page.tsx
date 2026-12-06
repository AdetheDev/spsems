import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AuthShell, StoryList } from "@/components/auth/AuthShell";
import { SignUpFlow } from "@/components/auth/SignUpFlow";
import { SIGN_UP_FLOWS, type SignUpRole } from "@/lib/signup";

export const metadata: Metadata = { title: "Create your account · SPSEMS" };

export function generateStaticParams() {
  return Object.keys(SIGN_UP_FLOWS).map((role) => ({ role }));
}

/** E2 Sign up (desktop) and R2 / SU / AD / CO (phone). */
export default async function CreateAccountPage({ params }: PageProps<"/create-account/[role]">) {
  const { role } = await params;
  if (!(role in SIGN_UP_FLOWS)) notFound();
  const { story, artTop, glowTop } = SIGN_UP_FLOWS[role as SignUpRole];

  return (
    <AuthShell
      wide
      plainOnPhone
      staff={role !== "student"}
      artTop={artTop}
      glowTop={glowTop}
      art="bottom"
      headline={story.headline}
      intro={story.intro}
      aside={<StoryList title="What happens next" items={story.next} />}
    >
      <Suspense>
        <SignUpFlow key={role} role={role as SignUpRole} />
      </Suspense>
    </AuthShell>
  );
}
