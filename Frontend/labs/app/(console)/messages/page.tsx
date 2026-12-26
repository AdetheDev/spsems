import type { Metadata } from "next";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { MessagingWorkspace } from "@/components/messaging/MessagingWorkspace";

export const metadata: Metadata = {
  title: "Messages — Legend Labs",
};

export default function MessagesPage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Messages"
        subtitle="Team channels, cross-team rooms, and direct messages with instant local notifications."
      />
      <Suspense fallback={null}>
        <MessagingWorkspace mode="team" />
      </Suspense>
    </div>
  );
}
