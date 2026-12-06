import type { Metadata } from "next";
import { AuthShell, BrandFooter, StoryList } from "@/components/auth/AuthShell";
import { SignInForm } from "@/components/auth/SignInForm";
import { INSTITUTIONS } from "@/lib/institutions";

const brand = INSTITUTIONS.kwasu;

export const metadata: Metadata = { title: `Sign in · ${brand.name}` };

/** E1k / R1k: sign-in in the institution's colours (set up in O1–O4). Slide 1: the crest. */
export default function InstitutionSignInPage() {
  return (
    <AuthShell
      brand={brand}
      headline="Every final-year project, from proposal to clearance."
      intro="Students see their next step. Supervisors see who has waited longest. The project office sees the whole cycle."
      aside={
        <>
          <StoryList items={["Proposal", "Supervision", "Final evaluation", "Clearance"]} />
          <BrandFooter />
        </>
      }
    >
      <SignInForm />
    </AuthShell>
  );
}
