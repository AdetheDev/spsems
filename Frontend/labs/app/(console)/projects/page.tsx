import type { Metadata } from "next";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { ProjectsTable } from "@/components/console/ProjectsTable";
import { getProjects } from "@/lib/data";

export const metadata: Metadata = {
  title: "Projects — Legend Labs",
};

export default function ProjectsPage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Projects"
        subtitle="Everything the team is building, and where it runs."
        actions={
          // TODO: open the new-project flow once it's designed.
          <button type="button" className={ui.primaryButton}>
            New project
          </button>
        }
      />
      <Suspense fallback={null}>
        <Projects />
      </Suspense>
    </div>
  );
}

async function Projects() {
  return <ProjectsTable projects={await getProjects()} />;
}
