import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import ui from "@/components/ui/ui.module.css";
import { getMe, getOverview } from "@/lib/data";

export const metadata: Metadata = { title: "Overview — SPSEMS Console" };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function OverviewPage() {
  return (
    <Suspense fallback={null}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const [me, data] = await Promise.all([getMe(), getOverview()]);
  const firstName = me.name.split(/\s+/)[0];

  return (
    <div className={ui.page}>
      <PageHeader
        title={`Hello, ${firstName}`}
        subtitle="What needs the SPSEMS team today."
        actions={
          me.isLead ? (
            <>
              <Link href="/institutions/new" className={ui.secondary}>
                Add institution
              </Link>
              <Link href="/setup-codes" className={ui.button}>
                Issue setup code
              </Link>
            </>
          ) : null
        }
      />

      <section className={ui.metrics} aria-label="Summary">
        <Link href="/support" className={ui.metric}>
          <span className={ui.metricLabel}>Open support requests</span>
          <span className={ui.metricValue}>{data.support.open}</span>
          <span className={ui.metricNote}>
            {data.support.unassigned ? `${data.support.unassigned} not taken yet` : "All taken"}
            {data.support.mine ? `, ${data.support.mine} yours` : ""}
          </span>
        </Link>
        <Link href="/institutions" className={ui.metric}>
          <span className={ui.metricLabel}>Institutions</span>
          <span className={ui.metricValue}>{data.institutions}</span>
          <span className={ui.metricNote}>On SPSEMS</span>
        </Link>
        <Link href="/setup-codes" className={ui.metric}>
          <span className={ui.metricLabel}>Active setup codes</span>
          <span className={ui.metricValue}>{data.activeSetupCodes}</span>
          <span className={ui.metricNote}>Not used yet</span>
        </Link>
        <Link href="/team" className={ui.metric}>
          <span className={ui.metricLabel}>Team</span>
          <span className={ui.metricValue}>{data.team.size}</span>
          <span className={ui.metricNote}>
            {data.team.withoutTwoStep ? `${plural(data.team.withoutTwoStep, "person")} without two-step` : "Everyone has two-step on"}
          </span>
        </Link>
      </section>

      <section className={ui.card} aria-labelledby="recent-heading">
        <div className={ui.cardHeader}>
          <h2 id="recent-heading" className={ui.cardTitle}>
            Recent activity
          </h2>
          <Link href="/audit-log" className={ui.link}>
            Audit log
          </Link>
        </div>
        {data.recent.length ? (
          <ul className={ui.list}>
            {data.recent.map((e) => (
              <li key={e.id}>
                <span>
                  <strong>{e.who}</strong> {e.action.toLowerCase()}
                  {e.subject ? <strong> {e.subject}</strong> : null}
                  {e.institution ? ` · ${e.institution}` : ""}
                </span>
                <span className={ui.muted}>{e.when}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={ui.empty}>Nothing yet. Changes the team makes show up here.</p>
        )}
      </section>
    </div>
  );
}
