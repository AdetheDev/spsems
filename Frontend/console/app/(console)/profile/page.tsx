import type { Metadata } from "next";
import { Suspense } from "react";
import { LineChart } from "@/components/charts/LineChart";
import { ProfileCard } from "@/components/profile/ProfileCard";
import styles from "@/components/profile/ProfileCard.module.css";
import { AppearanceCard } from "@/components/ThemeToggle";
import ui from "@/components/ui/ui.module.css";
import { getProfile } from "@/lib/data";

export const metadata: Metadata = { title: "Your profile — SPSEMS Console" };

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
  const { profile, activity, support } = await getProfile();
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
          <span className={ui.metricLabel}>Support replies</span>
          <span className={ui.metricValue}>{support.replies}</span>
          <span className={ui.metricNote}>{support.repliesLast30} in the last 30 days</span>
        </div>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Requests solved</span>
          <span className={ui.metricValue}>{support.solved}</span>
          <span className={ui.metricNote}>{support.open ? `${support.open} still open with you` : "None open with you"}</span>
        </div>
      </section>

      <section className={ui.card} aria-labelledby="activity-heading">
        <div className={ui.cardHeader}>
          <h2 id="activity-heading" className={ui.cardTitle}>
            Your activity in the console
          </h2>
        </div>
        <div className={ui.padded}>
          <LineChart
            label="Your activity per day over the last 30 days, by kind"
            days={activity.byKind.days}
            series={activity.byKind.series.map((s) => ({ key: s.key, label: s.label, values: s.counts }))}
          />
        </div>
      </section>

      <section className={ui.card} aria-labelledby="recent-heading">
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
  );
}
