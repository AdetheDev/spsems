import { cookies } from "next/headers";
import { Suspense } from "react";
import { ConsoleNav } from "@/components/ConsoleNav";
import { getMe, getSupportRequests } from "@/lib/data";
import { NAV_COOKIE } from "@/lib/nav";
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
  const [user, requests, jar] = await Promise.all([getMe(), getSupportRequests(), cookies()]);
  return (
    <ConsoleNav
      user={user}
      openSupport={requests.filter((r) => r.status !== "Solved").length}
      startCollapsed={jar.get(NAV_COOKIE)?.value === "1"}
    />
  );
}
