import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessRequestCard } from "@/components/console/AccessRequestCard";
import ui from "@/components/console/console.module.css";
import { EnvironmentList } from "@/components/console/EnvironmentList";
import { PageHeader } from "@/components/console/PageHeader";
import { TeamTable } from "@/components/console/TeamTable";
import { AlertList } from "@/components/console/Monitoring";
import { getAccessRequests, getAlerts, getEnvironments, getMembers } from "@/lib/data";

export const metadata: Metadata = {
  title: "Overview — Legend Labs",
};

function countBy<T>(items: T[], pick: (item: T) => boolean) {
  return items.filter(pick).length;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export default function OverviewPage() {
  return (
    <Suspense fallback={null}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const [members, environments, requests, alerts] = await Promise.all([
    getMembers(),
    getEnvironments(),
    getAccessRequests(),
    getAlerts(),
  ]);
  // Null when the viewer's role can't see access requests.
  const accessRequests = requests?.waiting ?? [];
  const owners = countBy(members, (m) => m.role === "Owner");
  const admins = countBy(members, (m) => m.role === "Admin");
  const developers = countBy(members, (m) => m.role === "Developer");
  const withoutTwoStep = countBy(members, (m) => !m.twoStep);
  const healthy = countBy(environments, (e) => e.healthy);
  const allHealthy = healthy === environments.length;
  const request = accessRequests[0];

  return (
    <div className={ui.page}>
      <PageHeader
        title="Overview"
        subtitle="Who can reach what, and what needs an owner today."
        actions={
          <Link href="/team/invite" className={ui.primaryButton}>
            Invite teammate
          </Link>
        }
      />

      <section className={ui.metrics} aria-label="Summary">
        <Link href="/team" className={ui.metric}>
          <span className={ui.metricLabel}>Team members</span>
          <span className={ui.metricValue}>{members.length}</span>
          <span className={ui.metricNote}>
            {plural(owners, "owner")}, {plural(admins, "admin")}, {plural(developers, "developer")}
          </span>
        </Link>
        <Link href="/access-requests" className={ui.metric}>
          <span className={ui.metricLabel}>Waiting for approval</span>
          <span className={ui.metricValue}>{accessRequests.length}</span>
          <span className={ui.metricNote}>
            {accessRequests.length === 1 ? "Access request" : "Access requests"}
          </span>
        </Link>
        <div className={ui.metric}>
          <span className={ui.metricLabel}>Without two-step sign-in</span>
          <span className={`${ui.metricValue} ${withoutTwoStep ? ui.warning : ""}`}>
            {withoutTwoStep}
          </span>
          <span className={ui.metricNote}>Blocked from production until on</span>
        </div>
        <Link href="/environments" className={ui.metric}>
          <span className={ui.metricLabel}>Environments</span>
          <span className={ui.metricValue}>
            {healthy} of {environments.length}
          </span>
          <span className={`${ui.metricNote} ${allHealthy ? ui.noteSuccess : ui.noteWarning}`}>
            {allHealthy ? "Both healthy" : `${environments.length - healthy} need attention`}
          </span>
        </Link>
      </section>

      <div className={ui.columns}>
        <section
          className={`${ui.card} ${ui.tableCard} ${ui.mainColumn}`}
          aria-labelledby="team-heading"
        >
          <div className={ui.cardHeader}>
            <h2 id="team-heading" className={ui.cardTitle}>
              Team and access
            </h2>
            <Link href="/team" className={ui.textLink}>
              Manage
            </Link>
          </div>
          <TeamTable members={members} />
        </section>

        <div className={ui.sideColumn}>
          {request ? <AccessRequestCard request={request} /> : null}
          <EnvironmentList environments={environments} />
          <AlertList alerts={alerts.slice(0, 6)} showProject />
        </div>
      </div>
    </div>
  );
}
