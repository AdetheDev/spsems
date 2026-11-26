"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { accessRequests, currentUser } from "@/lib/sample-data";
import styles from "./ConsoleNav.module.css";

// Only /overview exists so far; the other routes are placeholders for upcoming screens.
const ITEMS = [
  { href: "/overview", label: "Overview" },
  { href: "/projects", label: "Projects" },
  { href: "/environments", label: "Environments" },
  { href: "/team", label: "Team and access" },
  {
    href: "/access-requests",
    label: "Access requests",
    count: accessRequests.length,
  },
  { href: "/audit-log", label: "Audit log" },
  { href: "/settings", label: "Settings" },
];

/** Sidebar on wide screens; a top bar with a menu button on narrow ones. */
export function ConsoleNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <nav
      className={`${styles.nav} ${open ? styles.open : ""}`}
      aria-label="Console"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className={styles.bar}>
        <div className={styles.brand}>
          <Image src="/brand/ll-mark-nav.svg" alt="" width={16} height={25} priority />
          <span className={styles.wordmark}>LEGEND LABS</span>
        </div>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls="console-menu"
          onClick={() => setOpen((o) => !o)}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d={open ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
          </svg>
          <span className={styles.srOnly}>{open ? "Close menu" : "Open menu"}</span>
        </button>
      </div>

      <div id="console-menu" className={styles.panel}>
        <ul className={styles.menu}>
          {ITEMS.map((item) => {
            const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`${styles.item} ${current ? styles.current : ""}`}
                  aria-current={current ? "page" : undefined}
                  onClick={close}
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
      </div>
    </nav>
  );
}
