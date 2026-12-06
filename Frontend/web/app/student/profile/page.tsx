import type { Metadata } from "next";
import { ProfilePage } from "@/components/profile/ProfilePage";
import { PROFILES } from "@/lib/profile";

export const metadata: Metadata = { title: "Profile · SPSEMS" };

/** R15 Student / Profile (phone); desktop uses the BP layout. */
export default function StudentProfile() {
  return <ProfilePage role="student" profile={PROFILES.student!} />;
}
