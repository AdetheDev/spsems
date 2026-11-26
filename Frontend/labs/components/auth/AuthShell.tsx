import Image from "next/image";
import type { ReactNode } from "react";
import styles from "./AuthShell.module.css";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <aside className={styles.aside}>
        <div className={styles.brand}>
          <Image src="/brand/ll-mark-small.svg" alt="" width={19} height={29.6875} priority />
          <span className={styles.wordmark}>LEGEND LABS</span>
        </div>
        <div className={styles.markArea}>
          <Image src="/brand/ll-mark.svg" alt="Legend Labs" width={192} height={300} priority />
        </div>
        <p className={styles.tagline}>Built for ambitious builders.</p>
      </aside>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
