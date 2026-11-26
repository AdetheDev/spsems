import type { Metadata } from "next";
import { AccessRequestsList } from "@/components/console/AccessRequestsList";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { accessRequests } from "@/lib/sample-data";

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
      <AccessRequestsList requests={accessRequests} />
    </div>
  );
}
