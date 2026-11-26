"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { accessRequests, currentUser } from "@/lib/sample-data";
import styles from "./ConsoleNav.module.css";

// Only /overview exists so far; the other routes are placeholders for upcoming screens.
const ITEMS = [
  { href: "/overview", label: "Overview" },
  { href: "/projects", label: "Projects" },
  { href: "/environments", label: "Environments" },
  { href: "/team", label: "Team and access" },
  { href: "/access-requests", label: "Access requests", count: accessRequests.length },
  { href: "/audit-log", label: "Audit log" },
  { href: "/settings", label: "Settings" },
];

export function ConsoleNav() {
  const pathname = usePathname();

  return (
    <nav className={styles.nav} aria-label="Console">
      <div className={styles.brand}>
        <Image src="/brand/ll-mark-nav.svg" alt="" width={16} height={25} priority />
        <span className={styles.wordmark}>LEGEND LABS</span>
      </div>

      <ul className={styles.menu}>
        {ITEMS.map((item) => {
          const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`${styles.item} ${current ? styles.current : ""}`}
                aria-current={current ? "page" : undefined}
              >
                {current ? (
                  <Image src="/icons/nav-current.svg" alt="" width={6} height={6} />
                ) : null}
                <span className={styles.label}>{item.label}</span>
                {item.count ? (
                  <span className={styles.count} aria-label={`${item.count} pending`}>
                    {item.count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className={styles.user}>
        <span className={styles.avatar} aria-hidden="true">
          {currentUser.initials}
        </span>
        <span className={styles.who}>
          <span className={styles.name}>{currentUser.name}</span>
          <span className={styles.role}>{currentUser.role}</span>
        </span>
        {/* TODO: end the session server-side once auth exists. */}
        <Link href="/sign-in" className={styles.signOut}>
          Sign out
        </Link>
      </div>
    </nav>
  );
}
