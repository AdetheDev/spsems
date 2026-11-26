import type { Metadata } from "next";
import Link from "next/link";
import { roleDescriptions, teamMembers } from "@/components/team/sample-members";
import styles from "@/components/team/Team.module.css";

export const metadata: Metadata = { title: "Team — SPSEMS Console" };

export default function TeamPage() {
  // TODO: load the team from the API.
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.title}>
          <div className={styles.titleRow}>
            <h1>Team</h1>
            <span className={styles.pill}>Sample data</span>
          </div>
          <p className={styles.subtitle}>People who can sign in to the SPSEMS console.</p>
        </div>
        <Link href="/team/invite" className={styles.button}>
          Invite teammate
        </Link>
      </header>

      <div className={styles.row}>
        <div className={styles.card}>
          <table className={styles.table}>
            <colgroup>
              <col />
              <col className={styles.colRole} />
              <col className={styles.colTwoStep} />
              <col className={styles.colActive} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Role</th>
                <th scope="col">Two-step sign-in</th>
                <th scope="col">Last active</th>
              </tr>
            </thead>
            <tbody>
              {teamMembers.map((m) => (
                <tr key={m.id}>
                  <th scope="row" className={styles.name} data-label="Name">
                    {m.isYou ? `${m.name} (you)` : m.name}
                  </th>
                  <td data-label="Role">{m.role}</td>
                  <td className={m.twoStepOn ? styles.on : styles.off} data-label="Two-step sign-in">{m.twoStepOn ? "On" : "Off"}</td>
                  <td className={styles.muted} data-label="Last active">{m.lastActive}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className={styles.roles} aria-labelledby="roles-title">
          <h2 id="roles-title">Roles</h2>
          <dl>
            {roleDescriptions.map((r) => (
              <div key={r.role} className={styles.role}>
                <dt>{r.role}</dt>
                <dd>{r.description}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
