import type { Metadata } from "next";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { MessagingWorkspace } from "@/components/messaging/MessagingWorkspace";

export const metadata: Metadata = {
  title: "Support & Messages — Legend Labs",
};

export default function SupportPage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Messages"
        subtitle="Unified support threads, team channels, cross-team rooms, and direct messages with instant device notifications."
      />
      <Suspense fallback={null}>
        <MessagingWorkspace mode="all" initialTab="support" />
      </Suspense>
    </div>
  );
}
