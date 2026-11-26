import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { EnvironmentList } from "@/components/console/EnvironmentList";
import { PageHeader } from "@/components/console/PageHeader";
import { getProject, members, projects, type Project, type Role } from "@/lib/sample-data";
import styles from "./page.module.css";

export function generateStaticParams() {
  return projects.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[id]">): Promise<Metadata> {
  const project = getProject((await params).id);
  return { title: `${project?.name ?? "Project"} — Legend Labs` };
}

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={null}>
      {params.then(({ id }) => {
        const project = getProject(id);
        if (!project) notFound();
        return <ProjectDetail project={project} />;
      })}
    </Suspense>
  );
}

/** "Owner, admin, 2 developers": counts only when there's more than one. */
function describeRoles(roles: Role[]) {
  const order: Role[] = ["Owner", "Admin", "Developer"];
  const parts = order
    .map((role) => {
      const n = roles.filter((r) => r === role).length;
      const word = role.toLowerCase();
      return n === 0 ? null : n === 1 ? word : `${n} ${word}s`;
    })
    .filter(Boolean)
    .join(", ");
  return parts.charAt(0).toUpperCase() + parts.slice(1);
}

function ProjectDetail({ project }: { project: Project }) {
  const people = project.people.flatMap(({ memberId, reach }) => {
    const member = members.find((m) => m.id === memberId);
    return member ? [{ ...member, reach }] : [];
  });
  const healthy = project.environments.filter((e) => e.healthy).length;
  const allHealthy = healthy === project.environments.length;

  return (
    <div className={ui.page}>
      <PageHeader
        title={project.name}
        subtitle={project.summary}
        breadcrumb={[{ href: "/projects", label: "Projects" }]}
        actions={
          <>
            {/* TODO: open the add-person flow once it's designed. */}
            <button type="button" className={ui.secondaryButton}>
              Add person
            </button>
            {project.repoUrl ? (
              <a
                href={project.repoUrl}
                className={ui.primaryButton}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open repository
              </a>
            ) : null}
          </>
        }
      />

      <section className={ui.metrics} aria-label="Summary">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Environments</span>
          <span className={ui.metricValue}>
            {healthy} of {project.environments.length}
          </span>
          <span className={`${ui.metricNote} ${allHealthy ? ui.noteSuccess : ui.noteWarning}`}>
            {allHealthy ? "Both healthy" : `${project.environments.length - healthy} need attention`}
          </span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>People</span>
          <span className={ui.metricValue}>{people.length}</span>
          <span className={ui.metricNote}>{describeRoles(people.map((p) => p.role))}</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Last deploy</span>
          <span className={ui.metricValue}>{project.lastDeploy.short}</span>
          <span className={ui.metricNote}>{project.lastDeploy.detail}</span>
        </div>
      </section>

      <div className={ui.columns}>
        <section
          className={`${ui.card} ${ui.tableCard} ${ui.mainColumn}`}
          aria-labelledby="people-heading"
        >
          <div className={ui.cardHeader}>
            <h2 id="people-heading" className={ui.cardTitle}>
              Who can work on it
            </h2>
          </div>
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" style={{ width: 122 }}>
                  Role
                </th>
                <th scope="col" style={{ width: 252 }}>
                  Can reach
                </th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className={ui.rowTitle}>
                    {p.name}
                    {p.isYou ? " (you)" : ""}
                  </th>
                  <td data-label="Role">{p.role}</td>
                  <td data-label="Can reach" data-wide>
                    {p.twoStep ? (
                      p.reach
                    ) : (
                      <span className={`${ui.warningPill} ${styles.smallPill}`}>
                        {p.reach} only until two-step is on
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className={ui.sideColumn}>
          <section className={`${ui.card} ${styles.parts}`} aria-labelledby="parts-heading">
            <h2 id="parts-heading" className={ui.cardTitle}>
              Parts
            </h2>
            <dl className={styles.partList}>
              {project.parts.map((part) => (
                <div key={part.name} className={styles.part}>
                  <dt>{part.name}</dt>
                  <dd>{part.tech}</dd>
                </div>
              ))}
            </dl>
          </section>
          <EnvironmentList environments={project.environments} />
        </div>
      </div>
    </div>
  );
}
