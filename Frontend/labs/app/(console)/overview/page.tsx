import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessRequestCard } from "@/components/console/AccessRequestCard";
import ui from "@/components/console/console.module.css";
import { EnvironmentList } from "@/components/console/EnvironmentList";
import { AlertList } from "@/components/console/Monitoring";
import { PageHeader } from "@/components/console/PageHeader";
import {
  formatCurrencyTotals,
  formatHours,
  formatMoneyMinor,
  formatShortDate,
  leaveKindLabel,
  milestoneStatusLabel,
} from "@/lib/erp";
import {
  getAccessRequests,
  getAlerts,
  getEnvironments,
  getErpOverview,
  getMe,
  getMembers,
} from "@/lib/data";
import { stageLabel, type Stage } from "@/lib/types";
import styles from "./overview.module.css";

export const metadata: Metadata = {
  title: "Overview — Legend Labs",
};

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
  const [me, erp, environments, requests, alerts, members] = await Promise.all([
    getMe(),
    getErpOverview(),
    getEnvironments(),
    getAccessRequests(),
    getAlerts(),
    getMembers(),
  ]);

  const isAdmin = erp.canManage;
  const accessRequests = requests?.waiting ?? [];
  const firstRequest = accessRequests[0];
  const healthyEnvs = environments.filter((e) => e.healthy).length;
  const allHealthy = environments.length > 0 && healthyEnvs === environments.length;
  const withoutTwoStep = members.filter((m) => !m.twoStep).length;

  const comm = erp.commercial;
  const cap = erp.capacity;
  const app = erp.approvals;

  const approvalItems = [
    app.pendingTimesheets > 0
      ? { href: "/timesheets?scope=all", label: "Timesheet submissions", count: app.pendingTimesheets }
      : null,
    app.pendingLeave > 0
      ? { href: "/capacity", label: "Leave & PTO requests", count: app.pendingLeave }
      : null,
    app.pendingTasks > 0
      ? { href: "/tasks", label: "Task proposals", count: app.pendingTasks }
      : null,
    isAdmin && app.pendingAccessRequests > 0
      ? { href: "/access-requests", label: "Access requests", count: app.pendingAccessRequests }
      : null,
    erp.finance && erp.finance.overdueInvoices > 0
      ? { href: "/invoices", label: "Overdue invoices", count: erp.finance.overdueInvoices }
      : null,
  ].filter((x): x is { href: string; label: string; count: number } => x !== null);

  return (
    <div className={ui.page}>
      <PageHeader
        title={`Welcome back, ${me.name.split(/\s+/)[0]}`}
        subtitle={
          isAdmin
            ? "Commercial pipeline, active client delivery, team capacity, and approvals at a glance."
            : "Your weekly hours, assigned tasks, active projects, and live environment health."
        }
        actions={
          isAdmin ? (
            <>
              <Link href="/timesheets" className={ui.secondaryButton}>
                Log time
              </Link>
              <Link href="/deals" className={ui.secondaryButton}>
                Deals
              </Link>
              <Link href="/projects/new" className={ui.primaryButton}>
                + New project
              </Link>
            </>
          ) : (
            <>
              <Link href="/timesheets" className={ui.secondaryButton}>
                Log time
              </Link>
              <Link href="/tasks?new=1" className={ui.primaryButton}>
                + New task
              </Link>
            </>
          )
        }
      />

      {/* Role-scoped executive KPI strip */}
      {isAdmin && comm && cap ? (
        <section className={ui.metrics} aria-label="Executive summary">
          <Link href="/deals" className={ui.metric}>
            <span className={ui.metricLabel}>Open pipeline</span>
            <span className={ui.metricValue}>{formatCurrencyTotals(comm.openPipelineByCurrency)}</span>
            <span className={ui.metricNote}>
              {plural(comm.openDealsCount, "open deal")} · Weighted{" "}
              {formatCurrencyTotals(comm.weightedPipelineByCurrency)}
            </span>
          </Link>

          <Link href="/clients" className={ui.metric}>
            <span className={ui.metricLabel}>Active clients</span>
            <span className={ui.metricValue}>{comm.activeClients}</span>
            <span className={ui.metricNote}>
              {plural(comm.totalClients, "client")} total · {plural(comm.activeContracts, "active contract")}
            </span>
          </Link>

          <Link href="/capacity" className={ui.metric}>
            <span className={ui.metricLabel}>Team utilization</span>
            <span
              className={`${ui.metricValue} ${
                cap.overloadedCount > 0 ? ui.warning : ""
              }`}
            >
              {cap.avgUtilizationPct}%
            </span>
            <span className={ui.metricNote}>
              {cap.overloadedCount > 0
                ? `${cap.overloadedCount} overloaded · ${cap.benchCount} bench`
                : `${formatHours(cap.teamLoggedWeek)} logged · ${cap.benchCount} bench`}
            </span>
          </Link>

          <Link href={approvalItems[0]?.href ?? "/timesheets"} className={ui.metric}>
            <span className={ui.metricLabel}>Needs approval</span>
            <span className={`${ui.metricValue} ${app.total > 0 ? ui.warning : ""}`}>{app.total}</span>
            <span className={ui.metricNote}>
              {app.total === 0
                ? "All queues clear"
                : `${app.pendingTimesheets} time · ${app.pendingLeave} leave · ${app.pendingTasks} tasks`}
            </span>
          </Link>
        </section>
      ) : (
        <section className={ui.metrics} aria-label="Your summary">
          <Link href="/timesheets" className={ui.metric}>
            <span className={ui.metricLabel}>Logged this week</span>
            <span className={ui.metricValue}>{formatHours(erp.myWeek.loggedHours)}</span>
            <span className={ui.metricNote}>
              {erp.myWeek.plannedHours > 0
                ? `of ${formatHours(erp.myWeek.plannedHours)} planned · ${formatHours(erp.myWeek.billableHours)} billable`
                : `${formatHours(erp.myWeek.billableHours)} billable`}
            </span>
          </Link>

          <Link href="/tasks" className={ui.metric}>
            <span className={ui.metricLabel}>Your open tasks</span>
            <span
              className={`${ui.metricValue} ${erp.myTasks.overdueCount > 0 ? ui.warning : ""}`}
            >
              {erp.myTasks.openCount}
            </span>
            <span className={ui.metricNote}>
              {erp.myTasks.overdueCount > 0
                ? `${erp.myTasks.overdueCount} overdue`
                : erp.myTasks.dueTodayCount > 0
                  ? `${erp.myTasks.dueTodayCount} due today`
                  : "All on schedule"}
            </span>
          </Link>

          <Link href="/projects" className={ui.metric}>
            <span className={ui.metricLabel}>Active projects</span>
            <span className={ui.metricValue}>{erp.projects.length}</span>
            <span className={`${ui.metricNote} ${allHealthy ? ui.noteSuccess : ui.noteWarning}`}>
              {healthyEnvs} of {environments.length} environments healthy
            </span>
          </Link>

          <Link href="/capacity" className={ui.metric}>
            <span className={ui.metricLabel}>Upcoming leave</span>
            <span className={ui.metricValue} style={{ fontSize: 18 }}>
              {erp.myWeek.upcomingLeave
                ? formatShortDate(erp.myWeek.upcomingLeave.startDate)
                : "None"}
            </span>
            <span className={ui.metricNote}>
              {erp.myWeek.upcomingLeave
                ? `${leaveKindLabel(erp.myWeek.upcomingLeave.kind)} · ${erp.myWeek.upcomingLeave.status}`
                : "Request PTO in Capacity"}
            </span>
          </Link>
        </section>
      )}

      <div className={ui.columns}>
        {/* Main Column */}
        <div className={`${ui.mainColumn} ${styles.stack}`}>
          {/* Active Projects & Delivery Pulse */}
          <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="projects-pulse-heading">
            <div className={ui.cardHeader}>
              <h2 id="projects-pulse-heading" className={ui.cardTitle}>
                Active projects &amp; delivery
              </h2>
              <Link href="/projects" className={ui.textLink}>
                All projects
              </Link>
            </div>
            {erp.projects.length === 0 ? (
              <p className={styles.emptyPad}>No projects assigned yet.</p>
            ) : (
              <table className={ui.table}>
                <thead>
                  <tr>
                    <th scope="col">Project</th>
                    <th scope="col">Stage</th>
                    <th scope="col">Next milestone</th>
                    <th scope="col">Tasks</th>
                    <th scope="col">Health</th>
                  </tr>
                </thead>
                <tbody>
                  {erp.projects.map((p) => {
                    const envsOk = p.totalEnvs > 0 && p.healthyEnvs === p.totalEnvs;
                    return (
                      <tr key={p.id}>
                        <th scope="row" className={ui.rowTitle}>
                          <Link href={`/projects/${p.id}`}>{p.name}</Link>
                          <div className={styles.projMeta}>
                            {p.clientName ? (
                              <Link href={`/clients/${p.clientId}`} className={ui.textLink}>
                                {p.clientName}
                              </Link>
                            ) : (
                              "Internal"
                            )}
                            {p.targetLaunchDate ? ` · Launch ${formatShortDate(p.targetLaunchDate)}` : ""}
                          </div>
                        </th>
                        <td data-label="Stage">
                          <span className={styles.chip}>{stageLabel(p.stage as Stage | null)}</span>
                        </td>
                        <td data-label="Next milestone">
                          {p.nextMilestone ? (
                            <>
                              <div>{p.nextMilestone.title}</div>
                              <div className={styles.projMeta}>
                                {p.nextMilestone.dueDate
                                  ? `Due ${formatShortDate(p.nextMilestone.dueDate)}`
                                  : "No due date"}
                              </div>
                            </>
                          ) : (
                            <span className={ui.muted}>—</span>
                          )}
                        </td>
                        <td data-label="Tasks" className={styles.money}>
                          <Link href={`/tasks?project=${encodeURIComponent(p.id)}`}>
                            {p.openTasks} open
                          </Link>
                        </td>
                        <td data-label="Health">
                          <span className={`${styles.chip} ${envsOk ? styles.chipOk : styles.chipWarn}`}>
                            {p.healthyEnvs}/{p.totalEnvs} ok
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>

          {/* Upcoming Commercial Milestones (Owner / Admin only) */}
          {isAdmin && comm && comm.upcomingMilestones.length > 0 ? (
            <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="milestones-heading">
              <div className={ui.cardHeader}>
                <h2 id="milestones-heading" className={ui.cardTitle}>
                  Upcoming deliverable milestones
                </h2>
                <Link href="/clients" className={ui.textLink}>
                  Clients
                </Link>
              </div>
              <table className={ui.table}>
                <thead>
                  <tr>
                    <th scope="col">Milestone</th>
                    <th scope="col">Due</th>
                    <th scope="col">Status</th>
                    <th scope="col">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {comm.upcomingMilestones.map((m) => (
                    <tr key={m.id}>
                      <th scope="row" className={ui.rowTitle}>
                        <Link href={`/projects/${m.projectId}`}>{m.title}</Link>
                        <div className={styles.projMeta}>{m.projectName}</div>
                      </th>
                      <td data-label="Due">{m.dueDate ? formatShortDate(m.dueDate) : "TBD"}</td>
                      <td data-label="Status">
                        <span className={styles.chip}>{milestoneStatusLabel(m.status)}</span>
                      </td>
                      <td data-label="Value" className={styles.money}>
                        {formatMoneyMinor(m.amountMinor, m.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {/* Your Open Tasks */}
          <section className={`${ui.card} ${ui.tableCard}`} aria-labelledby="my-tasks-heading">
            <div className={ui.cardHeader}>
              <h2 id="my-tasks-heading" className={ui.cardTitle}>
                Your focus tasks ({erp.myTasks.openCount})
              </h2>
              <Link href="/tasks" className={ui.textLink}>
                Open task sheet
              </Link>
            </div>
            {erp.myTasks.items.length === 0 ? (
              <p className={styles.emptyPad}>No open tasks assigned to you right now.</p>
            ) : (
              <table className={ui.table}>
                <thead>
                  <tr>
                    <th scope="col">Task</th>
                    <th scope="col">Priority</th>
                    <th scope="col">Status</th>
                    <th scope="col">Due</th>
                  </tr>
                </thead>
                <tbody>
                  {erp.myTasks.items.map((t) => (
                    <tr key={t.id}>
                      <th scope="row" className={ui.rowTitle}>
                        <Link href={t.projectId ? `/tasks?project=${encodeURIComponent(t.projectId)}` : "/tasks"}>
                          {t.title}
                        </Link>
                      </th>
                      <td data-label="Priority">
                        <span
                          className={`${styles.chip} ${
                            t.priority === "urgent"
                              ? styles.chipDanger
                              : t.priority === "high"
                                ? styles.chipWarn
                                : ""
                          }`}
                        >
                          {t.priority}
                        </span>
                      </td>
                      <td data-label="Status">
                        {t.status === "in_progress" ? "In progress" : "Not started"}
                      </td>
                      <td data-label="Due">{t.finishDate ? formatShortDate(t.finishDate) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        {/* Side Column */}
        <div className={ui.sideColumn}>
          {/* Unified Approvals Queue */}
          {approvalItems.length > 0 ? (
            <section className={`${ui.card} ${styles.queueCard}`} aria-labelledby="approvals-heading">
              <h2 id="approvals-heading" className={ui.cardTitle}>
                Action queue
              </h2>
              <div className={styles.queueList}>
                {approvalItems.map((item) => (
                  <Link key={item.label} href={item.href} className={styles.queueRow}>
                    <span>{item.label}</span>
                    <span className={styles.queueCount}>{item.count}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {firstRequest ? <AccessRequestCard request={firstRequest} /> : null}

          {/* Weekly Time & Capacity Pulse */}
          <section className={`${ui.card} ${styles.pulseCard}`} aria-labelledby="pulse-heading">
            <h2 id="pulse-heading" className={ui.cardTitle}>
              {isAdmin && cap ? "Capacity & time pulse" : "Your week"}
            </h2>
            {isAdmin && cap ? (
              <>
                <div className={styles.pulseRow}>
                  <span className={styles.pulseBig}>{cap.avgUtilizationPct}%</span>
                  <span className={styles.pulseSub}>
                    {formatHours(cap.teamLoggedWeek)} logged ({formatHours(cap.teamBillableWeek)} billable)
                  </span>
                </div>
                <div className={styles.barTrack}>
                  <div
                    className={`${styles.barFill} ${
                      cap.avgUtilizationPct > 100
                        ? styles.barFillDanger
                        : cap.avgUtilizationPct < 50
                          ? styles.barFillWarn
                          : ""
                    }`}
                    style={{ width: `${Math.min(100, cap.avgUtilizationPct)}%` }}
                  />
                </div>
                <div className={styles.pillRow}>
                  <span className={styles.chip}>{plural(cap.teamCount, "teammate")}</span>
                  {cap.overloadedCount > 0 ? (
                    <span className={`${styles.chip} ${styles.chipDanger}`}>
                      {cap.overloadedCount} overloaded
                    </span>
                  ) : null}
                  {cap.benchCount > 0 ? (
                    <span className={`${styles.chip} ${styles.chipWarn}`}>{cap.benchCount} bench</span>
                  ) : null}
                  {withoutTwoStep > 0 ? (
                    <span className={`${styles.chip} ${styles.chipWarn}`}>{withoutTwoStep} without 2FA</span>
                  ) : null}
                </div>
                {cap.onLeaveThisWeek.length > 0 ? (
                  <p className={styles.pulseSub} style={{ margin: 0 }}>
                    On leave this week: <strong>{cap.onLeaveThisWeek.join(", ")}</strong>
                  </p>
                ) : null}
                <div className={styles.quickRow}>
                  <Link href="/capacity" className={ui.secondaryButton}>
                    8-week grid
                  </Link>
                  <Link href="/timesheets?scope=all" className={ui.secondaryButton}>
                    Timesheets
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div className={styles.pulseRow}>
                  <span className={styles.pulseBig}>{formatHours(erp.myWeek.loggedHours)}</span>
                  <span className={styles.pulseSub}>
                    of {formatHours(erp.myWeek.plannedHours || 40)} target
                  </span>
                </div>
                <div className={styles.barTrack}>
                  <div
                    className={styles.barFill}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((erp.myWeek.loggedHours / (erp.myWeek.plannedHours || 40)) * 100),
                      )}%`,
                    }}
                  />
                </div>
                <div className={styles.quickRow}>
                  <Link href="/timesheets" className={ui.primaryButton}>
                    + Log time
                  </Link>
                  <Link href="/capacity" className={ui.secondaryButton}>
                    Schedule &amp; leave
                  </Link>
                </div>
              </>
            )}
          </section>

          <EnvironmentList environments={environments} />
          <AlertList alerts={alerts.slice(0, 5)} showProject />
        </div>
      </div>
    </div>
  );
}
