import { Suspense } from "react";
import { ConsoleNav } from "@/components/ConsoleNav";
import { getAccessRequests, getMe, getSupportRequests, getTasks } from "@/lib/data";
import styles from "./layout.module.css";

export default function ConsoleLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<div className={styles.shell}><div className={styles.workspaceWrap}><div className={styles.workspace}><main className={styles.main}>{children}</main></div></div></div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const [user, support, tasks, requests] = await Promise.all([
    getMe(),
    getSupportRequests(),
    getTasks().catch(() => null),
    getAccessRequests().catch(() => null),
  ]);
  return (
    <ConsoleNav
      user={user}
      openSupport={support.filter((r) => r.status !== "Solved").length}
      pendingTasks={tasks?.waiting ?? 0}
      pendingRequests={requests?.waiting.length ?? 0}
    >
      <main className={styles.main}>{children}</main>
    </ConsoleNav>
  );
}
