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
import { ProjectCommercialPanel } from "@/components/erp/ProjectCommercialPanel";
import { ProjectSlaPanel } from "@/components/erp/ProjectSlaPanel";
import { getMe, getMembers, getProject, getProjectCommercial, getProjectSla, getTasks } from "@/lib/data";
import { stageLabel, STAGES, type Role } from "@/lib/types";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Project — Legend Labs" };

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={null}>
      {params.then(async ({ id }) => {
        const [project, me, members, taskData, commercial, sla] = await Promise.all([
          getProject(id),
          getMe(),
          getMembers(),
          getTasks(id).catch(() => null),
          getProjectCommercial(id).catch(() => null),
          getProjectSla(id).catch(() => null),
        ]);
        const isOwner = me.role === "Owner";
        const canManage = isOwner || me.role === "Admin";
        const onProject = new Set(project.people.map((p) => p.id));
        const candidates = isOwner ? members.filter((m) => !onProject.has(m.id)).map((m) => ({ id: m.id, name: m.name })) : [];
        const everyone = canManage ? members.map((m) => ({ id: m.id, name: m.name })) : [];
        return (
          <ProjectDetail
            project={project}
            isOwner={isOwner}
            canManage={canManage}
            candidates={candidates}
            everyone={everyone}
            projectTasks={taskData?.tasks ?? []}
            commercial={commercial}
            sla={sla}
          />
        );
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
  isOwner: boolean;
  canManage: boolean;
  candidates: { id: string; name: string }[];
  everyone: { id: string; name: string }[];
  projectTasks: Awaited<ReturnType<typeof getTasks>>["tasks"];
  commercial: Awaited<ReturnType<typeof getProjectCommercial>>;
  sla: Awaited<ReturnType<typeof getProjectSla>>;
};

function initialsOf(name: string) {
  const clean = name.split("@")[0].replace(/[._-]+/g, " ").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (clean.slice(0, 2) || "?").toUpperCase();
}

function ProjectDetail({ project, isOwner, canManage, candidates, everyone, projectTasks, commercial, sla }: DetailProps) {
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
          <section className={`${ui.card} ${styles.accessCard}`} aria-labelledby="people-heading">
            <div className={styles.accessHead}>
              <div className={styles.accessTitleWrap}>
                <h2 id="people-heading" className={ui.cardTitle}>
                  Who can work on it
                </h2>
                <span className={styles.accessCount}>{people.length}</span>
              </div>
              {isOwner ? <AddPerson projectId={project.id} candidates={candidates} /> : null}
            </div>
            <ul className={styles.accessList}>
              {people.map((p) => {
                const roleKey = p.role.toLowerCase();
                return (
                  <li key={p.id} className={styles.accessRow}>
                    <div className={styles.accessPerson}>
                      <span className={styles.accessAvatar} aria-hidden="true">
                        {initialsOf(p.name)}
                      </span>
                      <div className={styles.accessIdentity}>
                        <span className={styles.accessName} title={p.name}>
                          {p.name}
                          {p.isYou ? <span className={styles.youTag}>you</span> : null}
                        </span>
                        <span className={styles.accessReach}>
                          {p.twoStep ? (
                            <>
                              <span className={styles.reachDotOk} aria-hidden="true" />
                              <span>{p.reach}</span>
                            </>
                          ) : (
                            <span className={`${ui.warningPill} ${styles.smallPill}`}>
                              {p.reach} only · 2FA off
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                    <div className={styles.accessRight}>
                      <span
                        className={`${styles.rolePill} ${
                          roleKey === "owner"
                            ? styles.roleOwner
                            : roleKey === "admin"
                              ? styles.roleAdmin
                              : styles.roleDev
                        }`}
                      >
                        {p.role}
                      </span>
                      {isOwner && !p.isYou ? (
                        <RemovePerson projectId={project.id} userId={p.id} name={p.name} />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          <ProjectTeams projectId={project.id} teams={project.teams} everyone={everyone} canManage={canManage} />
          {commercial ? <ProjectCommercialPanel projectId={project.id} data={commercial} /> : null}
          {sla ? <ProjectSlaPanel projectId={project.id} data={sla} canManage={canManage} /> : null}
          <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="project-tasks-heading">
            <div className={ui.cardHeader}>
              <h2 id="project-tasks-heading" className={ui.cardTitle}>
                Project tasks
              </h2>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Link href={`/tasks?project=${encodeURIComponent(project.id)}`} className={ui.muted} style={{ fontSize: 13 }}>
                  View all ({projectTasks.length})
                </Link>
                <Link
                  href={`/tasks?project=${encodeURIComponent(project.id)}&new=1`}
                  className={ui.secondaryButton}
                >
                  + Add task
                </Link>
              </div>
            </div>
            {projectTasks.length ? (
              <table className={ui.table}>
                <thead>
                  <tr>
                    <th scope="col">Task</th>
                    <th scope="col" style={{ width: 96 }}>
                      Priority
                    </th>
                    <th scope="col" style={{ width: 120 }}>
                      Status
                    </th>
                    <th scope="col" style={{ width: 116 }}>
                      Finish
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {projectTasks.slice(0, 6).map((t) => (
                    <tr key={t.id}>
                      <th scope="row" className={ui.rowTitle}>
                        <Link href={`/tasks?project=${encodeURIComponent(project.id)}`}>{t.title}</Link>
                      </th>
                      <td data-label="Priority">{(t.priority ?? "normal").replace(/^./, (c) => c.toUpperCase())}</td>
                      <td data-label="Status">
                        {t.status === "done" ? "Done" : t.status === "in_progress" ? "In progress" : "Not started"}
                      </td>
                      <td data-label="Finish">{t.finishDate ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className={ui.muted} style={{ padding: "14px 20px", margin: 0 }}>
                No tasks linked to {project.name} yet.
              </p>
            )}
          </section>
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
