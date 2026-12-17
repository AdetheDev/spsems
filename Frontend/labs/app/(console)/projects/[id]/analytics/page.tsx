import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LineChart } from "@/components/charts/LineChart";
import { SetUpTracking, Snippet } from "@/components/console/AnalyticsSetup";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { getAnalytics, getMe, getProject } from "@/lib/data";
import { formatAgo, formatWhen } from "@/lib/format";
import { stageLabel } from "@/lib/types";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Analytics — Legend Labs" };

const RANGES = [7, 30, 90];
const FEED_LABEL: Record<string, string> = {
  deploy_failed: "Build failed",
  site_error: "Browser error",
  check_failed: "Check failed",
  site_down: "Site down",
  site_up: "Back up",
};

export default function AnalyticsPage({
  params,
  searchParams,
}: PageProps<"/projects/[id]/analytics">) {
  return (
    <Suspense fallback={null}>
      {Promise.all([params, searchParams]).then(async ([{ id }, query]) => {
        const days = RANGES.includes(Number(query.days))
          ? Number(query.days)
          : 30;
        const [project, me, data] = await Promise.all([
          getProject(id),
          getMe(),
          getAnalytics(id, days),
        ]);
        const canManage = me.role === "Owner" || me.role === "Admin";
        const header = (
          <PageHeader
            title={`${project.name} analytics`}
            subtitle="Traffic, errors, deploys and uptime for this project."
            breadcrumb={[
              { href: "/projects", label: "Projects" },
              { href: `/projects/${id}`, label: project.name },
            ]}
          />
        );
        if (!data.active) {
          return (
            <div className={ui.page}>
              {header}
              <section className={`${ui.card} ${styles.empty}`}>
                <h2 className={ui.cardTitle}>
                  Analytics starts with development
                </h2>
                <p className={ui.muted}>
                  {project.name} is at the {stageLabel(project.stage)} stage.
                  Once it moves to Development, this page records its traffic,
                  errors, build logs, deploys and uptime.
                </p>
              </section>
            </div>
          );
        }
        const sum = (values: number[]) => values.reduce((n, v) => n + v, 0);
        const errors = sum(data.health.errors);
        return (
          <div className={ui.page}>
            {header}
            <nav className={styles.ranges} aria-label="Time range">
              {RANGES.map((r) => (
                <Link
                  key={r}
                  href={`/projects/${id}/analytics?days=${r}`}
                  className={r === days ? styles.rangeOn : styles.range}
                  aria-current={r === days ? "page" : undefined}
                >
                  Last {r} days
                </Link>
              ))}
            </nav>

            <section className={ui.metrics} aria-label="Summary">
              <div className={ui.metric}>
                <span className={ui.metricLabel}>Page views</span>
                <span className={ui.metricValue}>
                  {data.traffic.totalViews.toLocaleString("en-GB")}
                </span>
                <span className={ui.metricNote}>
                  {data.traffic.mobileShare}% on phones
                </span>
              </div>
              <div className={ui.metric}>
                <span className={ui.metricLabel}>Browser errors</span>
                <span className={ui.metricValue}>
                  {errors.toLocaleString("en-GB")}
                </span>
                <span
                  className={`${ui.metricNote} ${errors ? ui.noteWarning : ui.noteSuccess}`}
                >
                  {errors
                    ? `${data.health.topErrors.length} different`
                    : "None"}
                </span>
              </div>
              <div className={ui.metric}>
                <span className={ui.metricLabel}>Deploys</span>
                <span className={ui.metricValue}>{data.deploys.total}</span>
                <span className={ui.metricNote}>
                  {data.deploys.successRate === null
                    ? "None yet"
                    : `${data.deploys.successRate}% succeeded`}
                </span>
              </div>
              <div className={ui.metric}>
                <span className={ui.metricLabel}>Uptime</span>
                <span className={ui.metricValue}>
                  {data.uptime.percent === null
                    ? "–"
                    : `${data.uptime.percent}%`}
                </span>
                <span className={ui.metricNote}>
                  {data.uptime.percent === null
                    ? "No address checked"
                    : "Of all checks"}
                </span>
              </div>
            </section>

            {data.tracking === null ? (
              <section className={`${ui.card} ${styles.card}`}>
                <h2 className={ui.cardTitle}>Traffic and browser errors</h2>
                <p className={ui.muted}>
                  To count visits and catch JavaScript errors, add a one-line
                  snippet to the site. It uses no cookies and keeps no IP
                  addresses.
                </p>
                {canManage ? (
                  <SetUpTracking projectId={id} />
                ) : (
                  <p className={ui.muted}>An owner or admin can set it up.</p>
                )}
              </section>
            ) : null}

            <div className={styles.grid}>
              <section
                className={`${ui.card} ${styles.card}`}
                aria-labelledby="traffic-heading"
              >
                <h2 id="traffic-heading" className={ui.cardTitle}>
                  Traffic
                </h2>
                <LineChart
                  label="Page views and visitors per day"
                  days={data.days}
                  series={[
                    {
                      key: "views",
                      label: "Page views",
                      values: data.traffic.views,
                    },
                    {
                      key: "visitors",
                      label: "Visitors",
                      values: data.traffic.visitors,
                    },
                  ]}
                />
              </section>
              <section
                className={`${ui.card} ${styles.card}`}
                aria-labelledby="health-heading"
              >
                <h2 id="health-heading" className={ui.cardTitle}>
                  Problems
                </h2>
                <LineChart
                  label="Browser errors, failed deploys and alerts per day"
                  days={data.days}
                  series={[
                    {
                      key: "errors",
                      label: "Browser errors",
                      values: data.health.errors,
                    },
                    {
                      key: "failed",
                      label: "Failed deploys",
                      values: data.health.failedDeploys,
                    },
                    {
                      key: "alerts",
                      label: "Alerts",
                      values: data.health.alerts,
                    },
                  ]}
                />
              </section>
              <section
                className={`${ui.card} ${styles.card}`}
                aria-labelledby="deploys-heading"
              >
                <h2 id="deploys-heading" className={ui.cardTitle}>
                  Deploys
                </h2>
                <LineChart
                  label="Successful and failed deploys per day"
                  days={data.days}
                  series={[
                    {
                      key: "ok",
                      label: "Succeeded",
                      values: data.deploys.succeeded,
                    },
                    {
                      key: "failed",
                      label: "Failed",
                      values: data.deploys.failed,
                    },
                  ]}
                />
              </section>
              <section
                className={`${ui.card} ${styles.card}`}
                aria-labelledby="speed-heading"
              >
                <h2 id="speed-heading" className={ui.cardTitle}>
                  Response time
                </h2>
                {data.uptime.responseTimes.length ? (
                  <LineChart
                    label="Average response time per day, by environment"
                    days={data.days}
                    unit=" ms"
                    series={data.uptime.responseTimes}
                  />
                ) : (
                  <p className={ui.muted}>
                    Add the site&apos;s address in the Uptime card on the
                    project page to measure it.
                  </p>
                )}
              </section>
            </div>

            <div className={styles.grid}>
              <section
                className={`${ui.card} ${ui.tableCard}`}
                aria-labelledby="pages-heading"
              >
                <div className={ui.cardHeader}>
                  <h2 id="pages-heading" className={ui.cardTitle}>
                    Top pages
                  </h2>
                </div>
                <Ranked
                  rows={data.traffic.topPages.map((p) => [p.path, p.views])}
                  empty="No page views yet."
                />
              </section>
              <section
                className={`${ui.card} ${ui.tableCard}`}
                aria-labelledby="refs-heading"
              >
                <div className={ui.cardHeader}>
                  <h2 id="refs-heading" className={ui.cardTitle}>
                    Where visitors come from
                  </h2>
                </div>
                <Ranked
                  rows={data.traffic.topReferrers.map((r) => [
                    r.referrer,
                    r.views,
                  ])}
                  empty="No other sites yet."
                />
              </section>
            </div>

            <section
              className={`${ui.card} ${ui.tableCard}`}
              aria-labelledby="errors-heading"
            >
              <div className={ui.cardHeader}>
                <h2 id="errors-heading" className={ui.cardTitle}>
                  Most common browser errors
                </h2>
              </div>
              {data.health.topErrors.length ? (
                <table className={ui.table}>
                  <thead>
                    <tr>
                      <th scope="col">Error</th>
                      <th scope="col" style={{ width: 90 }}>
                        Times
                      </th>
                      <th scope="col" style={{ width: 160 }}>
                        Last seen
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.health.topErrors.map((e) => (
                      <tr key={e.message}>
                        <th scope="row" className={styles.message}>
                          {e.message}
                        </th>
                        <td data-label="Times">{e.count}</td>
                        <td data-label="Last seen">{formatAgo(e.lastAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className={`${ui.muted} ${styles.pad}`}>
                  No browser errors in this time.
                </p>
              )}
            </section>

            <section
              className={`${ui.card} ${styles.card}`}
              aria-labelledby="log-heading"
            >
              <h2 id="log-heading" className={ui.cardTitle}>
                Log
              </h2>
              {data.feed.length ? (
                <>
                  <ul className={styles.feed}>
                    {data.feed.slice(0, 10).map(feedItem)}
                  </ul>
                  {data.feed.length > 10 ? (
                    <details>
                      <summary className={styles.summary}>
                        Show {data.feed.length - 10} more
                      </summary>
                      <ul className={styles.feed}>
                        {data.feed.slice(10).map(feedItem)}
                      </ul>
                    </details>
                  ) : null}
                </>
              ) : (
                <p className={ui.muted}>Nothing went wrong in this time.</p>
              )}
            </section>

            {data.tracking ? (
              <section
                className={`${ui.card} ${styles.card}`}
                aria-labelledby="tracking-heading"
              >
                <h2 id="tracking-heading" className={ui.cardTitle}>
                  Site tracking
                </h2>
                <p className={ui.muted}>
                  {data.tracking.lastHitAt
                    ? `Last heard from the site ${formatAgo(data.tracking.lastHitAt).toLowerCase()}.`
                    : "Nothing received yet. Add this to every page of the site, just before </head>:"}
                </p>
                <Snippet value={data.tracking.snippet} />
                <p className={ui.muted}>
                  Views are matched to staging or production by the address set
                  in the Uptime card. No cookies, no IP addresses kept; views
                  are kept 90 days, errors 30.
                </p>
              </section>
            ) : null}
          </div>
        );
      })}
    </Suspense>
  );
}

function Ranked({ rows, empty }: { rows: [string, number][]; empty: string }) {
  if (!rows.length)
    return <p className={`${ui.muted} ${styles.pad}`}>{empty}</p>;
  const top = Math.max(...rows.map((r) => r[1]));
  return (
    <ol className={styles.ranked}>
      {rows.map(([name, n]) => (
        <li key={name}>
          <span className={styles.rankName}>{name}</span>
          <span className={styles.rankValue}>{n.toLocaleString("en-GB")}</span>
          <span
            className={styles.rankBar}
            style={{ width: `${(n / top) * 100}%` }}
            aria-hidden="true"
          />
        </li>
      ))}
    </ol>
  );
}

const feedItem = (
  item: { at: string; kind: string; text: string; detail: string | null },
  i: number,
) => (
  <li key={`${item.at}-${i}`} className={styles.feedItem}>
    <span className={styles.feedKind}>
      {FEED_LABEL[item.kind] ?? item.kind}
    </span>
    <span className={styles.feedBody}>
      <span className={styles.feedText}>{item.text}</span>
      <span className={ui.muted}>{formatWhen(item.at)}</span>
      {item.detail ? (
        item.kind === "deploy_failed" ? (
          <details>
            <summary className={styles.summary}>Build log</summary>
            <pre className={styles.log}>{item.detail}</pre>
          </details>
        ) : (
          <span className={`${ui.muted} ${styles.message}`}>{item.detail}</span>
        )
      ) : null}
    </span>
  </li>
);
