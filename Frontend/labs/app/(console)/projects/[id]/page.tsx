import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { AddPerson, ConsoleLinkEditor, OpenConsole, RemovePerson, StageSelect } from "@/components/console/Controls";
import { DeployHistory } from "@/components/console/DeployHistory";
import { EnvironmentList } from "@/components/console/EnvironmentList";
import { HostingCard } from "@/components/console/HostingCard";
import { AlertList, UptimeCard } from "@/components/console/Monitoring";
import { PageHeader } from "@/components/console/PageHeader";
import { ProjectTeams } from "@/components/console/ProjectTeams";
import { getMe, getMembers, getProject } from "@/lib/data";
import { stageLabel, STAGES, type Role } from "@/lib/types";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Project — Legend Labs" };

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={null}>
      {params.then(async ({ id }) => {
        const [project, me, members] = await Promise.all([getProject(id), getMe(), getMembers()]);
        const canManage = me.role === "Owner" || me.role === "Admin";
        const onProject = new Set(project.people.map((p) => p.id));
        const candidates = canManage ? members.filter((m) => !onProject.has(m.id)).map((m) => ({ id: m.id, name: m.name })) : [];
        const everyone = canManage ? members.map((m) => ({ id: m.id, name: m.name })) : [];
        return <ProjectDetail project={project} canManage={canManage} candidates={candidates} everyone={everyone} />;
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

type DetailProps = {
  project: Awaited<ReturnType<typeof getProject>>;
  canManage: boolean;
  candidates: { id: string; name: string }[];
  everyone: { id: string; name: string }[];
};

function ProjectDetail({ project, canManage, candidates, everyone }: DetailProps) {
  const people = project.people;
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
            {canManage ? <AddPerson projectId={project.id} candidates={candidates} /> : null}
            <Link href={`/projects/${project.id}/analytics`} className={ui.secondaryButton}>
              Analytics
            </Link>
            {project.consoleChanges.length ? (
              <Link href={`/projects/${project.id}/changes`} className={ui.secondaryButton}>
                Console changes
              </Link>
            ) : null}
            {project.consoleUrl ? <OpenConsole url={project.consoleUrl} signIn={project.consoleSignIn} /> : null}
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
          <span className={ui.metricLabel}>Stage</span>
          <span className={`${ui.metricValue} ${styles.stage}`}>{stageLabel(project.stage)}</span>
          {canManage ? (
            <StageSelect projectId={project.id} stage={project.stage} />
          ) : (
            <span className={ui.metricNote}>{STAGES.find((s) => s.value === project.stage)?.hint}</span>
          )}
        </div>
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
        <div className={`${ui.mainColumn} ${styles.mainStack}`}>
          <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="people-heading">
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
                  {canManage ? (
                    <th scope="col" style={{ width: 110 }}>
                      <span className={ui.muted}>Change</span>
                    </th>
                  ) : null}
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
                    {canManage ? (
                      <td>{p.isYou ? null : <RemovePerson projectId={project.id} userId={p.id} name={p.name} />}</td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <ProjectTeams projectId={project.id} teams={project.teams} everyone={everyone} canManage={canManage} />
          <AlertList alerts={project.alerts} />
          <DeployHistory deploys={project.recentDeploys} />
        </div>

        <div className={ui.sideColumn}>
          {canManage || project.consoleUrl ? (
            <section className={`${ui.card} ${styles.parts}`} aria-labelledby="console-heading">
              <h2 id="console-heading" className={ui.cardTitle}>
                Console
              </h2>
              <p className={`${ui.muted} ${styles.link}`}>
                {project.consoleUrl ? project.consoleUrl.replace(/^https:\/\//, "") : "No console link yet."}
              </p>
              {canManage ? <ConsoleLinkEditor projectId={project.id} url={project.consoleUrl} /> : null}
            </section>
          ) : null}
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
          <UptimeCard environments={project.uptime} canManage={canManage} />
          <HostingCard projectId={project.id} connections={project.hosting} canManage={canManage} />
        </div>
      </div>
    </div>
  );
}
