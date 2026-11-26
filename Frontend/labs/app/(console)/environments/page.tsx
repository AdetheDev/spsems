import type { Metadata } from "next";
import Link from "next/link";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { environmentDetails, environments, getProject, recentDeploys } from "@/lib/sample-data";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Environments — Legend Labs",
};

export default function EnvironmentsPage() {
  const envName = (id: string) => environments.find((e) => e.id === id)?.name ?? id;

  return (
    <div className={ui.page}>
      <PageHeader
        title="Environments"
        subtitle="Where the team’s projects run. Production changes need an owner or admin."
      />

      <div className={styles.envGrid}>
        {environments.map((env) => {
          const detail = environmentDetails[env.id];
          const project = detail ? getProject(detail.projectId) : undefined;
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
                <span className={`${styles.status} ${env.healthy ? ui.success : ui.warning}`}>
                  {env.healthy ? "Healthy" : "Needs attention"}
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
                      {project ? (
                        <Link href={`/projects/${project.id}`} className={styles.inlineLink}>
                          {project.name}
                        </Link>
                      ) : (
                        detail.projectId
                      )}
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
                <td data-label="Environment">{envName(d.environmentId)}</td>
                <td data-label="Project">{getProject(d.projectId)?.name ?? d.projectId}</td>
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
