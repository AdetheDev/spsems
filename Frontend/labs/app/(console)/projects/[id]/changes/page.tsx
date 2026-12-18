import type { Metadata } from "next";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { getProject } from "@/lib/data";

export const metadata: Metadata = { title: "Console changes — Legend Labs" };

/** What has changed in the SPSEMS console, written in Backend/labs/changelog.py. */
export default function ChangesPage({ params }: PageProps<"/projects/[id]/changes">) {
  return <Suspense fallback={null}>{params.then(({ id }) => <Changes id={id} />)}</Suspense>;
}

async function Changes({ id }: { id: string }) {
  const project = await getProject(id);
  return (
    <div className={ui.page}>
      <PageHeader
        title="Console changes"
        subtitle="Every update to the SPSEMS console, newest first."
        breadcrumb={[
          { href: "/projects", label: "Projects" },
          { href: `/projects/${project.id}`, label: project.name },
        ]}
      />
      <section className={`${ui.card} ${ui.tableCard}`} aria-label="Console changes">
        <table className={ui.table}>
          <thead>
            <tr>
              <th scope="col" style={{ width: 160 }}>
                Date
              </th>
              <th scope="col">Change</th>
            </tr>
          </thead>
          <tbody>
            {project.consoleChanges.length ? (
              project.consoleChanges.map((c) => (
                <tr key={`${c.date}-${c.text}`}>
                  <td className={ui.muted} data-label="Date">
                    {c.date}
                  </td>
                  <td data-label="Change" data-wide>
                    {c.text}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={2} className={ui.muted}>
                  No changes recorded for this project.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
