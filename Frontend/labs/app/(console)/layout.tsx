import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ConsoleNav } from "@/components/console/ConsoleNav";
import { getAccessRequests, getMe } from "@/lib/data";
import { NAV_COOKIE, TEAMS_LATER_COOKIE } from "@/lib/nav";
import styles from "./layout.module.css";

export default function ConsoleLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={styles.shell}>
      <Suspense fallback={null}>
        <Nav />
      </Suspense>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

async function Nav() {
  const [user, requests, jar] = await Promise.all([getMe(), getAccessRequests(), cookies()]);
  if (user.chooseTeams && !jar.has(TEAMS_LATER_COOKIE)) redirect("/choose-teams");
  return (
    <ConsoleNav
      user={user}
      pending={requests?.waiting.length ?? 0}
      startCollapsed={jar.get(NAV_COOKIE)?.value === "1"}
    />
  );
}
