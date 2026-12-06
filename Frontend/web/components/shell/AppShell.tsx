"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { SHELLS, isActive, type Role } from "@/lib/nav";
import { AccountButton } from "./AccountButton";
import { Logo } from "./Logo";
import styles from "./Shell.module.css";

/**
 * Layout for every signed-in screen: sidebar on desktop, tab bar on phones.
 * Use it once in each role's layout.tsx: <AppShell role="student">.
 */
export function AppShell({ role, children }: { role: Role; children: ReactNode }) {
  const pathname = usePathname();
  const shell = SHELLS[role];
  const home = `/${role}`;
  const profileHref = `/${role}/profile`;

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href={home} className={styles.brand} aria-label="SPSEMS home">
          <Logo />
        </Link>
        <nav aria-label="Main">
          <ul className={styles.navList}>
            {shell.sidebar.map((item) => {
              const current = isActive(pathname, item.href, item.href === home, item.also);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`${styles.navItem} ${current ? styles.navActive : ""}`}
                    aria-current={current ? "page" : undefined}
                  >
                    <Icon name={item.icon} />
                    <span className={styles.navLabel}>{item.label}</span>
                    {item.badge ? (
                      <span className={styles.navBadge}>
                        {item.badge}
                        <span className="sr-only"> unread</span>
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <AccountButton user={shell.user} profileHref={profileHref} />
      </aside>

      <main className={styles.main}>{children}</main>

      <nav className={styles.tabBar} aria-label="Main">
        {shell.tabs.map((item) => {
          const current = isActive(pathname, item.href, item.href === home, item.also);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.tab} ${current ? styles.tabActive : ""}`}
              aria-current={current ? "page" : undefined}
            >
              <span className={styles.tabIcon}>
                <Icon name={item.icon} size={22} />
                {item.badge ? <span className={styles.unreadDot} aria-label={`${item.badge} unread`} /> : null}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
