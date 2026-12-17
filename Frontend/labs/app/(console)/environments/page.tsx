import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { RecordDeploy } from "@/components/console/Controls";
import { PageHeader } from "@/components/console/PageHeader";
import { getEnvironmentCards, getRecentDeploys } from "@/lib/data";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Environments — Legend Labs",
};

export default function EnvironmentsPage() {
  return (
    <Suspense fallback={null}>
      <Environments />
    </Suspense>
  );
}

async function Environments() {
  const [environments, recentDeploys] = await Promise.all([getEnvironmentCards(), getRecentDeploys()]);

  return (
    <div className={ui.page}>
      <PageHeader
        title="Environments"
        subtitle="Where the team’s projects run. Production changes need an owner or admin."
      />

      <div className={styles.envGrid}>
        {environments.map((env) => {
          const detail = env;
          const project = env.project;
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
              {detail ? (
                <dl className={styles.details}>
                  <div>
                    <dt>Last deploy</dt>
                    <dd>{detail.lastDeploy}</dd>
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
                    <dt>Who can deploy</dt>
                    <dd>{detail.whoCanDeploy}</dd>
                  </div>
                  <div>
                    <dt>Rule</dt>
                    <dd>{detail.rule}</dd>
                  </div>
                </dl>
              ) : null}
              <RecordDeploy environmentId={env.id} blocker={env.youCanDeploy ? null : env.deployBlocker} />
            </section>
          );
        })}
      </div>

      <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="deploys-heading">
        <div className={ui.cardHeader}>
          <h2 id="deploys-heading" className={ui.cardTitle}>
            Recent deploys
          </h2>
        </div>
        <table className={ui.table}>
          <thead>
            <tr>
              <th scope="col" style={{ width: 176 }}>
                When
              </th>
              <th scope="col" style={{ width: 162 }}>
                Environment
              </th>
              <th scope="col" style={{ width: 162 }}>
                Project
              </th>
              <th scope="col">By</th>
              <th scope="col" style={{ width: 156 }}>
                Result
              </th>
            </tr>
          </thead>
          <tbody>
            {recentDeploys.map((d) => (
              <tr key={d.id}>
                <td className={ui.muted} data-label="When">{d.when}</td>
                <td data-label="Environment">{d.environment}</td>
                <td data-label="Project">{d.project}</td>
                <td data-label="By">{d.by}</td>
                <td className={d.result === "Succeeded" ? ui.success : ui.warning} data-label="Result">{d.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
