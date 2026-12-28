import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ConsoleNav } from "@/components/console/ConsoleNav";
import { getAccessRequests, getErpOverview, getMe, getTasks } from "@/lib/data";
import { NAV_COOKIE, TEAMS_LATER_COOKIE } from "@/lib/nav";
import styles from "./layout.module.css";

export default function ConsoleLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<div className={styles.shell}><div className={styles.workspaceWrap}><div className={styles.workspace}><main className={styles.main}>{children}</main></div></div></div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const [user, requests, tasks, overview, jar] = await Promise.all([
    getMe(),
    getAccessRequests(),
    getTasks().catch(() => null),
    getErpOverview().catch(() => null),
    cookies(),
  ]);
  if (user.chooseTeams && !jar.has(TEAMS_LATER_COOKIE)) redirect("/choose-teams");
  return (
    <ConsoleNav
      user={user}
      pendingRequests={requests?.waiting.length ?? 0}
      pendingTasks={tasks?.waiting ?? 0}
      pendingTimesheets={overview?.approvals.pendingTimesheets ?? 0}
      pendingLeave={overview?.approvals.pendingLeave ?? 0}
      overdueInvoices={overview?.finance?.overdueInvoices ?? 0}
      expiringAssets={overview?.expiringAssets ?? 0}
      initialCollapsed={jar.get(NAV_COOKIE)?.value === "1"}
    >
      <main className={styles.main}>{children}</main>
    </ConsoleNav>
  );
}
