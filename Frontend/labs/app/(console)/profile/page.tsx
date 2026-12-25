import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LineChart } from "@/components/charts/LineChart";
import ui from "@/components/console/console.module.css";
import { ProfileCard } from "@/components/console/ProfileCard";
import styles from "@/components/console/ProfileCard.module.css";
import { AppearanceCard } from "@/components/console/ThemeToggle";
import { getProfile } from "@/lib/data";
import { stageLabel } from "@/lib/types";

export const metadata: Metadata = { title: "Your profile — Legend Labs" };

export default function ProfilePage() {
  return (
    <Suspense fallback={null}>
      <Profile />
    </Suspense>
  );
}

const joinedLabel = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : null;

async function Profile() {
  const { profile, activity, deploys, projects } = await getProfile();
  return (
    <div className={ui.page}>
      <ProfileCard profile={{ ...profile, joined: joinedLabel(profile.joinedAt) }} />
      <AppearanceCard />

      <section className={ui.metrics} aria-label="Your numbers">
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Sign-ins</span>
          <span className={ui.metricValue}>{activity.signInsLast30}</span>
          <span className={ui.metricNote}>Last 30 days</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Changes</span>
          <span className={ui.metricValue}>{activity.actionsLast30}</span>
          <span className={ui.metricNote}>Last 30 days, {activity.actionsAllTime} in all</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Deploys</span>
          <span className={ui.metricValue}>{deploys.total}</span>
          <span className={`${ui.metricNote} ${deploys.failed ? ui.noteWarning : ""}`}>
            {deploys.total ? `${deploys.succeeded} succeeded, ${deploys.failed} failed` : "None yet"}
          </span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Projects</span>
          <span className={ui.metricValue}>{projects.length}</span>
          <span className={ui.metricNote}>You&apos;re on</span>
        </div>
      </section>

      <section className={ui.card} aria-labelledby="activity-heading">
        <div className={ui.cardHeader}>
          <h2 id="activity-heading" className={ui.cardTitle}>
            Your activity in Legend Labs
          </h2>
        </div>
        <div className={styles.chart}>
          <LineChart
            label="Your activity per day over the last 30 days, by kind"
            days={activity.byKind.days}
            series={activity.byKind.series.map((s) => ({ key: s.key, label: s.label, values: s.counts }))}
          />
        </div>
      </section>

      <div className={ui.columns}>
        <section className={`${ui.card} ${ui.tableCard} ${ui.mainColumn}`} aria-labelledby="your-projects-heading">
          <div className={ui.cardHeader}>
            <h2 id="your-projects-heading" className={ui.cardTitle}>
              Your projects
            </h2>
          </div>
          <table className={ui.table}>
            <thead>
              <tr>
                <th scope="col">Project</th>
                <th scope="col">Stage</th>
                <th scope="col">Your deploys</th>
                <th scope="col">Your last deploy</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className={ui.clickableRow}>
                  <td data-wide>
                    <Link href={`/projects/${p.id}`} className={ui.rowLink}>
                      {p.name}
                    </Link>
                  </td>
                  <td data-label="Stage">{stageLabel(p.stage)}</td>
                  <td data-label="Your deploys">{p.yourDeploys}</td>
                  <td className={ui.muted} data-label="Your last deploy">
                    {p.lastDeploy}
                  </td>
                </tr>
              ))}
              {projects.length === 0 ? (
                <tr>
                  <td colSpan={4} className={ui.muted}>
                    You aren&apos;t on any projects yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </section>

        <section className={`${ui.card} ${ui.sideColumn}`} aria-labelledby="recent-heading">
          <div className={ui.cardHeader}>
            <h2 id="recent-heading" className={ui.cardTitle}>
              Recently
            </h2>
          </div>
          <ul className={styles.recent}>
            {activity.recent.map((r) => (
              <li key={`${r.at}-${r.action}`}>
                <span>{r.action}</span>
                <span className={styles.when}>{r.when}</span>
              </li>
            ))}
            {activity.recent.length === 0 ? <li className={ui.muted}>Nothing yet.</li> : null}
          </ul>
        </section>
      </div>
    </div>
  );
}
