import type { Metadata } from "next";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { InviteForm } from "@/components/console/InviteForm";
import { PageHeader } from "@/components/console/PageHeader";
import { getProjects } from "@/lib/data";
import { roleDescriptions } from "@/lib/types";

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
      <Suspense fallback={null}>
        <Invite />
      </Suspense>
    </div>
  );
}

async function Invite() {
  const projects = await getProjects();
  return (
    <InviteForm
      projects={projects.map((p) => ({ id: p.id, name: p.name }))}
      roleHints={{
        Developer: roleDescriptions.Developer.inviteHint,
        Finance: roleDescriptions.Finance.inviteHint,
        Admin: roleDescriptions.Admin.inviteHint,
        Owner: roleDescriptions.Owner.inviteHint,
      }}
    />
  );
}
