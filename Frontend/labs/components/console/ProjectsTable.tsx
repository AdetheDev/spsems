"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { stageLabel, type ProjectRow } from "@/lib/types";
import ui from "./console.module.css";
import styles from "./ProjectsTable.module.css";
import { SearchBox } from "./SearchBox";

export function ProjectsTable({ projects }: { projects: ProjectRow[] }) {
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) =>
      [p.name, p.description, stageLabel(p.stage), ...p.stack, ...p.environments.map((e) => e.name)].some((field) =>
        field.toLowerCase().includes(q),
      ),
    );
  }, [projects, query]);

  return (
    <>
      <SearchBox label="Search projects" value={query} onChange={setQuery} />

      <div className={`${ui.card} ${ui.tableCard}`}>
        <table className={ui.table}>
          <thead>
            <tr>
              <th scope="col">Project</th>
              <th scope="col" className={styles.colStage}>
                Stage
              </th>
              <th scope="col" className={styles.colStack}>
                Built with
              </th>
              <th scope="col" className={styles.colEnvs}>
                Environments
              </th>
              <th scope="col" className={styles.colPeople}>
                People
              </th>
              <th scope="col" className={styles.colDeploy}>
                Last deploy
              </th>
              <th scope="col" className={styles.colChevron}>
                <span className={styles.srOnly}>Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr key={p.id} className={ui.clickableRow}>
                <td data-wide>
                  <Link href={`/projects/${p.id}`} className={`${ui.rowLink} ${styles.project}`}>
                    <span className={styles.name}>{p.name}</span>
                    <span className={ui.muted}>{p.description}</span>
                  </Link>
                </td>
                <td className={p.stage ? undefined : ui.muted} data-label="Stage">{stageLabel(p.stage)}</td>
                <td data-label="Built with" data-wide>{p.stack.join(", ")}</td>
                <td data-label="Environments">{p.environments.map((e) => e.name).join(", ")}</td>
                <td data-label="People">{p.peopleCount}</td>
                <td className={ui.muted} data-label="Last deploy">{p.lastDeployAgo}</td>
                <td className={ui.hideOnPhone}>
                  <span className={styles.chevron} aria-hidden="true">
                    <Image src="/icons/chevron-right.svg" alt="" width={7.33333} height={13.1667} />
                  </span>
                </td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <td colSpan={7} className={`${ui.muted} ${styles.empty}`}>
                  No projects match &ldquo;{query.trim()}&rdquo;.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <p className={styles.count} role="status">
        Showing {visible.length} {visible.length === 1 ? "project" : "projects"}
        {query.trim() && visible.length !== projects.length ? ` of ${projects.length}` : ""}
      </p>
    </>
  );
}
