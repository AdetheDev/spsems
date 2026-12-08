import type { Metadata } from "next";
import { InstitutionForm } from "@/components/admin/InstitutionForm";
import { PageHeader } from "@/components/ui/PageHeader";
import ui from "@/components/ui/ui.module.css";

export const metadata: Metadata = { title: "Add institution — SPSEMS Console" };

// Team leads only: the backend refuses anyone else.
export default function NewInstitutionPage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Add institution"
        subtitle="Next, issue it a setup code so its project office can set up SPSEMS."
        back={{ href: "/institutions", label: "Institutions" }}
      />
      <InstitutionForm />
    </div>
  );
}
