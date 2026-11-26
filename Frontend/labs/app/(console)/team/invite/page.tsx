import type { Metadata } from "next";
import ui from "@/components/console/console.module.css";
import { InviteForm } from "@/components/console/InviteForm";
import { PageHeader } from "@/components/console/PageHeader";
import { projects, roleDescriptions } from "@/lib/sample-data";

export const metadata: Metadata = {
  title: "Invite teammate — Legend Labs",
};

export default function InvitePage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Invite teammate"
        subtitle="They get an email with a link to set up their account."
        breadcrumb={[{ href: "/team", label: "Team and access" }]}
        sample={false}
      />
      <InviteForm
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        roleHints={{
          Developer: roleDescriptions.Developer.inviteHint,
          Admin: roleDescriptions.Admin.inviteHint,
          Owner: roleDescriptions.Owner.inviteHint,
        }}
      />
    </div>
  );
}
