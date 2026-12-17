import type { ProjectDeploy } from "@/lib/data";
import ui from "./console.module.css";
import styles from "./Hosting.module.css";

const ERROR_LINE =
  /\b(error|failed|failure|err!|exception|cannot|could not|not found|exit code [1-9])/i;
const OPEN_ON: Record<ProjectDeploy["source"], string> = {
  manual: "Open",
  vercel: "Open on Vercel",
  github: "Open on GitHub",
};

/** The project's last deploys. Failed ones reported by a platform carry the end of their build log. */
export function DeployHistory({ deploys }: { deploys: ProjectDeploy[] }) {
  return (
    <section
      className={`${ui.card} ${ui.tableCard}`}
      aria-labelledby="deploys-heading"
    >
      <div className={ui.cardHeader}>
        <h2 id="deploys-heading" className={ui.cardTitle}>
          Recent deploys
        </h2>
      </div>
      {deploys.length === 0 ? (
        <p className={`${ui.muted} ${styles.empty}`}>
          No deploys yet. Connect hosting and they show up here by themselves.
        </p>
      ) : (
        <ul className={styles.deploys}>
          {deploys.map((d) => (
            <li key={d.id} className={styles.deploy}>
              <div className={styles.deployRow}>
                <span
                  className={`${styles.result} ${d.failed ? styles.failed : styles.succeeded}`}
                >
                  {d.failed ? "Failed" : "Succeeded"}
                </span>
                <span className={styles.deployWhat}>
                  <span className={styles.deployEnv}>{d.environment}</span>
                  <span className={ui.muted}>
                    {d.when} ·{" "}
                    {d.source === "manual"
                      ? `recorded by ${d.by}`
                      : `reported by ${d.by}`}
                  </span>
                </span>
                {d.link ? (
                  <a
                    href={d.link}
                    className={ui.textLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {OPEN_ON[d.source]}
                  </a>
                ) : null}
              </div>
              {d.failed && d.log ? (
                <details className={styles.log}>
                  <summary>Show build log</summary>
                  <pre className={styles.logText}>
                    {d.log.split("\n").map((line, i) => (
                      <span
                        key={i}
                        className={
                          ERROR_LINE.test(line) ? styles.errorLine : undefined
                        }
                      >
                        {line}
                        {"\n"}
                      </span>
                    ))}
                  </pre>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
