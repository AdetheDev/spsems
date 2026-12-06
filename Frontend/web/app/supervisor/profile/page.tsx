import type { Metadata } from "next";
import { ProfilePage } from "@/components/profile/ProfilePage";
import { PROFILES } from "@/lib/profile";

export const metadata: Metadata = { title: "Profile · SPSEMS" };

/** BP Supervisor / Profile. */
export default function SupervisorProfile() {
  return <ProfilePage role="supervisor" profile={PROFILES.supervisor!} />;
}
