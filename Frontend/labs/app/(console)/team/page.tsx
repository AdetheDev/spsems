import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { TeamTable } from "@/components/console/TeamTable";
import { getMembers } from "@/lib/data";
import { roleDescriptions, type Role } from "@/lib/types";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Team and access — Legend Labs",
};

const ROLE_ORDER: Role[] = ["Owner", "Admin", "Developer"];

export default function TeamPage() {
  return (
    <div className={ui.page}>
      <PageHeader
        title="Team and access"
        subtitle="Everyone on the console and what they can reach."
        actions={
          <Link href="/team/invite" className={ui.primaryButton}>
            Invite teammate
          </Link>
        }
      />

      <div className={ui.columns}>
        <section className={`${ui.card} ${ui.tableCard} ${ui.mainColumn}`} aria-label="Team members">
          <Suspense fallback={null}>
            <Members />
          </Suspense>
        </section>

        <section className={`${ui.card} ${styles.roles}`} aria-labelledby="roles-heading">
          <h2 id="roles-heading" className={ui.cardTitle}>
            What each role can do
          </h2>
          <dl className={styles.roleList}>
            {ROLE_ORDER.map((role) => (
              <div key={role}>
                <dt>{role}</dt>
                <dd>{roleDescriptions[role].summary}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

async function Members() {
  return <TeamTable members={await getMembers()} />;
}
