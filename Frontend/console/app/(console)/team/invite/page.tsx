import type { Metadata } from "next";
import { InviteForm } from "@/components/admin/TeamControls";
import { PageHeader } from "@/components/ui/PageHeader";
import ui from "@/components/ui/ui.module.css";

export const metadata: Metadata = { title: "Invite teammate — SPSEMS Console" };

// Team leads only: the backend refuses anyone else.
export default function InvitePage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Invite teammate"
        subtitle="They get an email with a link to set their password."
        back={{ href: "/team", label: "Team" }}
      />
      <InviteForm />
    </div>
  );
}
