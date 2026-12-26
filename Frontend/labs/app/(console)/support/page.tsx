import type { Metadata } from "next";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { MessagingWorkspace } from "@/components/messaging/MessagingWorkspace";

export const metadata: Metadata = {
  title: "Support — Legend Labs",
};

export default function SupportPage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Support"
        subtitle="Support messaging pipeline — every message alerts all related parties on their phone and desktop."
      />
      <Suspense fallback={null}>
        <MessagingWorkspace mode="support" />
      </Suspense>
    </div>
  );
}
