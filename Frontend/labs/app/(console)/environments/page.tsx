import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { SyncVercelDeploys } from "@/components/console/Controls";
import { HostingCard } from "@/components/console/HostingCard";
import { PageHeader } from "@/components/console/PageHeader";
import { getEnvironmentCards, getMe, getProject, getRecentDeploys } from "@/lib/data";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Environments — Legend Labs",
};

const SOURCE_LABEL = {
  vercel: "Vercel",
  github: "GitHub Actions",
  manual: "Manual",
} as const;

export default function EnvironmentsPage() {
  return (
    <Suspense fallback={null}>
      <Environments />
    </Suspense>
  );
}

async function Environments() {
  const [me, environments, recentDeploys] = await Promise.all([
    getMe(),
    getEnvironmentCards(),
    getRecentDeploys(),
  ]);
  const canManage = me.role === "Owner" || me.role === "Admin";

  const projectMap = new Map<string, string>();
  for (const env of environments) {
    if (!projectMap.has(env.project.id)) projectMap.set(env.project.id, env.project.name);
  }
  const projectEntries = await Promise.all(
    Array.from(projectMap.entries()).map(async ([id, name]) => {
      const detail = await getProject(id).catch(() => null);
      return { id, name, hosting: detail?.hosting ?? [] };
    }),
  );
  const hostingByProject = new Map(projectEntries.map((p) => [p.id, p.hosting]));

  return (
    <div className={ui.page}>
      <PageHeader
        title="Environments"
        subtitle="Deployments and build logs are fetched automatically from Vercel for every environment with a domain set."
        actions={canManage ? <SyncVercelDeploys /> : undefined}
      />

      <div className={styles.envGrid}>
        {environments.map((env) => {
          const project = env.project;
          const connections = hostingByProject.get(project.id) ?? [];
          const readyProviders = connections.filter((c) => c.ready).map((c) => c.label);
          const domainLabel = env.url ? env.url.replace(/^https:\/\//, "") : null;

          return (
            // id lets other pages link straight to a card: /environments#staging
            <section
              key={env.id}
              id={env.id}
              className={`${ui.card} ${styles.envCard}`}
              aria-labelledby={`${env.id}-heading`}
            >
              <div className={styles.envTitle}>
                <h2 id={`${env.id}-heading`} className={ui.cardTitle}>
                  {env.name}
                </h2>
                <span className={`${styles.status} ${env.healthy && !env.siteDown ? ui.success : ui.warning}`}>
                  {env.siteDown ? "Site down" : env.healthy ? "Healthy" : "Needs attention"}
                </span>
              </div>
              <dl className={styles.details}>
                <div>
                  <dt>Domain</dt>
                  <dd>
                    {env.url && domainLabel ? (
                      <a href={env.url} className={styles.inlineLink} target="_blank" rel="noopener noreferrer">
                        {domainLabel}
                      </a>
                    ) : (
                      <Link href={`/projects/${project.id}`} className={`${styles.inlineLink} ${ui.muted}`}>
                        Add domain on project page to auto-sync
                      </Link>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Last deploy</dt>
                  <dd>{env.lastDeploy}</dd>
                </div>
                <div>
                  <dt>Project</dt>
                  <dd>
                    <Link href={`/projects/${project.id}`} className={styles.inlineLink}>
                      {project.name}
                    </Link>
                  </dd>
                </div>
                <div>
                  <dt>Deploy reporting</dt>
                  <dd>
                    {env.url ? (
                      <span className={ui.success}>
                        Automatic from Vercel{readyProviders.length ? ` (${readyProviders.join(" + ")})` : ""}
                      </span>
                    ) : readyProviders.length ? (
                      <span className={ui.success}>Automatic via {readyProviders.join(" & ")}</span>
                    ) : (
                      <span className={ui.muted}>Waiting for domain or webhook</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Who can deploy</dt>
                  <dd>{env.whoCanDeploy}</dd>
                </div>
                <div>
                  <dt>Rule</dt>
                  <dd>{env.rule}</dd>
                </div>
              </dl>
            </section>
          );
        })}
      </div>

      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="deploys-heading">
        <div className={ui.cardHeader}>
          <h2 id="deploys-heading" className={ui.cardTitle}>
            Recent deploys
          </h2>
          <span className={ui.muted}>Fetched automatically from Vercel every 5 minutes</span>
        </div>
        {recentDeploys.length ? (
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col" style={{ width: 176 }}>
                  When
                </th>
                <th scope="col" style={{ width: 156 }}>
                  Environment
                </th>
                <th scope="col" style={{ width: 144 }}>
                  Project
                </th>
                <th scope="col">Source &amp; log</th>
                <th scope="col" style={{ width: 120 }}>
                  Result
                </th>
              </tr>
            </thead>
            <tbody>
              {recentDeploys.map((d) => (
                <tr key={d.id}>
                  <td className={ui.muted} data-label="When">
                    {d.when}
                  </td>
                  <td data-label="Environment">{d.environment}</td>
                  <td data-label="Project">
                    {d.projectId ? (
                      <Link href={`/projects/${d.projectId}`} className={styles.inlineLink}>
                        {d.project}
                      </Link>
                    ) : (
                      d.project
                    )}
                  </td>
                  <td data-label="Source & log" data-wide>
                    <div className={styles.sourceStack}>
                      <span className={styles.sourceCell}>
                        <span>{d.source === "manual" ? d.by : `${SOURCE_LABEL[d.source]} · ${d.by}`}</span>
                        {d.link ? (
                          <a
                            href={d.link}
                            className={ui.textLink}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open deploy ↗
                          </a>
                        ) : null}
                      </span>
                      {d.log ? (
                        <details className={styles.logDetails}>
                          <summary>Show build log</summary>
                          <pre className={styles.logPre}>{d.log}</pre>
                        </details>
                      ) : null}
                    </div>
                  </td>
                  <td className={d.result === "Succeeded" ? ui.success : ui.warning} data-label="Result">
                    {d.result}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className={`${ui.muted} ${styles.empty}`}>
            No deploys logged yet. Add a domain on each project page and click Sync from Vercel to
            pull deployment logs automatically.
          </p>
        )}
      </section>

      {projectEntries.length ? (
        <section className={styles.hostingSection} aria-labelledby="auto-reporting-heading">
          <div className={styles.hostingHead}>
            <h2 id="auto-reporting-heading" className={styles.hostingTitle}>
              Hosting connections &amp; access keys
            </h2>
            <p className={ui.muted}>
              Legend Labs syncs deployments automatically using the backend&apos;s Vercel API token
              or a per-project Vercel access key configured below.
            </p>
          </div>
          <div className={styles.hostingGrid}>
            {projectEntries.map((project) => (
              <div key={project.id} id={`hosting-${project.id}`} className={styles.hostingItem}>
                <div className={styles.hostingProjectLabel}>
                  <Link href={`/projects/${project.id}`} className={styles.inlineLink}>
                    {project.name}
                  </Link>
                </div>
                <HostingCard projectId={project.id} connections={project.hosting} canManage={canManage} />
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
