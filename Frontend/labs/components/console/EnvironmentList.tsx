import Link from "next/link";
import ui from "./console.module.css";
import styles from "./EnvironmentList.module.css";

export type EnvironmentRow = {
  id: string;
  name: string;
  detail: string;
  healthy: boolean;
  /** Its uptime check is failing. */
  siteDown?: boolean;
};

/** "Environments" side card used on Overview and project pages. */
export function EnvironmentList({ environments }: { environments: EnvironmentRow[] }) {
  return (
    <section className={`${ui.card} ${styles.card}`} aria-labelledby="env-heading">
      <h2 id="env-heading" className={ui.cardTitle}>
        Environments
      </h2>
      {environments.map((env) => (
        <Link key={env.id} href={`/environments#${env.id}`} className={styles.environment}>
          <span className={styles.stack}>
            <span className={styles.name}>{env.name}</span>
            <span className={styles.detail}>{env.detail}</span>
          </span>
          <span className={`${styles.status} ${env.healthy && !env.siteDown ? ui.success : ui.warning}`}>
            {env.siteDown ? "Site down" : env.healthy ? "Healthy" : "Needs attention"}
          </span>
        </Link>
      ))}
    </section>
  );
}
