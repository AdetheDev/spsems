import { Suspense } from "react";
import { ConsoleNav } from "@/components/console/ConsoleNav";
import { getAccessRequests, getMe } from "@/lib/data";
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
  const [user, requests] = await Promise.all([getMe(), getAccessRequests()]);
  return <ConsoleNav user={user} pending={requests?.waiting.length ?? 0} />;
}
