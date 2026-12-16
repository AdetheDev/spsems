import type { Metadata } from "next";
import ui from "@/components/console/console.module.css";
import { NewProjectForm } from "@/components/console/NewProjectForm";
import { PageHeader } from "@/components/console/PageHeader";

export const metadata: Metadata = { title: "New project — Legend Labs" };

// Owners and admins only: the backend refuses anyone else.
export default function NewProjectPage() {
  return (
    <div className={ui.page} style={{ maxWidth: 760 }}>
      <PageHeader
        title="New project"
        subtitle="It starts with a staging and a production environment, and you on it."
        breadcrumb={[{ href: "/projects", label: "Projects" }]}
      />
      <NewProjectForm />
    </div>
  );
}
