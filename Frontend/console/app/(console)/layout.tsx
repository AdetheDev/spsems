import { Suspense } from "react";
import { ConsoleNav } from "@/components/ConsoleNav";
import { getMe, getSupportRequests } from "@/lib/data";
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
  const [user, requests] = await Promise.all([getMe(), getSupportRequests()]);
  return <ConsoleNav user={user} openSupport={requests.filter((r) => r.status !== "Solved").length} />;
}
