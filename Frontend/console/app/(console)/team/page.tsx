import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessRequestsPanel, MemberActions } from "@/components/admin/TeamControls";
import styles from "@/components/team/Team.module.css";
import { getAccessRequests, getMe, getTeam } from "@/lib/data";
import { roleDescriptions } from "@/lib/types";

export const metadata: Metadata = { title: "Team — SPSEMS Console" };

export default function TeamPage() {
  return (
    <Suspense fallback={null}>
      <Team />
    </Suspense>
  );
}

async function Team() {
  const [me, members, requests] = await Promise.all([getMe(), getTeam(), getAccessRequests()]);
  const lead = Boolean(me.isLead);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.title}>
          <div className={styles.titleRow}>
            <h1>Team</h1>
          </div>
          <p className={styles.subtitle}>People who can sign in to the SPSEMS console.</p>
        </div>
        {lead ? (
          <Link href="/team/invite" className={styles.button}>
            Invite teammate
          </Link>
        ) : null}
      </header>

      <div className={styles.row}>
        <div className={styles.card}>
          <table className={styles.table}>
            <colgroup>
              <col />
              <col className={styles.colRole} />
              <col className={styles.colTwoStep} />
              <col className={styles.colActive} />
              {lead ? <col style={{ width: 230 }} /> : null}
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Role</th>
                <th scope="col">Two-step sign-in</th>
                <th scope="col">Last active</th>
                {lead ? (
                  <th scope="col">
                    <span className={styles.muted}>Change</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <th scope="row" className={styles.name} data-label="Name">
                    <span className={styles.nameLine} title={m.username ? `@${m.username}` : m.name}>
                      {m.username ? `@${m.username}` : m.name}
                      {m.isYou ? " (you)" : ""}
                    </span>
                    {m.username && m.username !== m.name ? (
                      <span className={styles.subName} title={m.name}>
                        {m.name}
                      </span>
                    ) : null}
                  </th>
                  <td data-label="Role">{m.role}</td>
                  <td className={m.twoStepOn ? styles.on : styles.off} data-label="Two-step sign-in">{m.twoStepOn ? "On" : "Off"}</td>
                  <td className={styles.muted} data-label="Last active">{m.lastActive}</td>
                  {lead ? <td>{m.isYou ? null : <MemberActions id={m.id} name={m.name} role={m.role} />}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={styles.side}>
          {requests ? <AccessRequestsPanel waiting={requests.waiting} /> : null}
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
    </div>
  );
}
