import type { Metadata } from "next";
import { Suspense } from "react";
import { ConsoleMessagesHub } from "@/components/messaging/ConsoleMessagesHub";
import { PageHeader } from "@/components/ui/PageHeader";
import ui from "@/components/ui/ui.module.css";
import { getSupportRequests } from "@/lib/data";

export const metadata: Metadata = { title: "Messages & Support — SPSEMS Console" };

export default function MessagesPage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Messages"
        subtitle="School support threads with the application owner alongside team and cross-team messaging."
      />
      <Suspense fallback={null}>
        <UnifiedHub defaultTab="team" />
      </Suspense>
    </div>
  );
}

async function UnifiedHub({ defaultTab }: { defaultTab: "support" | "team" }) {
  const supportRequests = await getSupportRequests();
  return <ConsoleMessagesHub supportRequests={supportRequests} defaultTab={defaultTab} />;
}
