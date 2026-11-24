import type { ReactNode } from "react";
import type { InstitutionTheme } from "@/lib/auth/theme";
import { InstitutionMark } from "./InstitutionMark";
import styles from "./AuthShell.module.css";

export function AuthShell({
  theme,
  children,
}: {
  theme: InstitutionTheme;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell}>
      <aside className={styles.brand}>
        <div className={styles.brandTop}>
          <InstitutionMark theme={theme} />
          <span className={styles.wordmark}>{theme.institutionName}</span>
        </div>
        <div className={styles.brandCenter}>
          <InstitutionMark theme={theme} large />
        </div>
        <p className={styles.tagline}>{theme.tagline}</p>
      </aside>
      <main id="main-content" className={styles.panel}>
        <div className={styles.content}>{children}</div>
      </main>
    </div>
  );
}
