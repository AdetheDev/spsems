import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessRequestsList } from "@/components/console/AccessRequestsList";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { getAccessRequests } from "@/lib/data";

export const metadata: Metadata = {
  title: "Access requests — Legend Labs",
};

export default function AccessRequestsPage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Access requests"
        subtitle="People asking for a console role. Owners approve or decline each one."
      />
      <Suspense fallback={null}>
        <Requests />
      </Suspense>
    </div>
  );
}

async function Requests() {
  const requests = await getAccessRequests();
  if (!requests) {
    return <p className={ui.muted}>Only owners and admins can see access requests.</p>;
  }
  return <AccessRequestsList requests={requests.waiting} recentlyDecided={requests.decided} />;
}
