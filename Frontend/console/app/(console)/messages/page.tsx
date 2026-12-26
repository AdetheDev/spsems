import type { Metadata } from "next";
import { Suspense } from "react";
import { MessagingWorkspace } from "@/components/messaging/MessagingWorkspace";
import { PageHeader } from "@/components/ui/PageHeader";
import ui from "@/components/ui/ui.module.css";

export const metadata: Metadata = { title: "Messages — SPSEMS Console" };

export default function MessagesPage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Messages"
        subtitle="Communicate within your team, across teams, or directly with any teammate."
      />
      <Suspense fallback={null}>
        <MessagingWorkspace mode="team" />
      </Suspense>
    </div>
  );
}
