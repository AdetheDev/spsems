"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { currentUser, openSupportCount } from "@/lib/sample-data";
import { ChatIcon, CloseIcon, DocIcon, GridIcon, HomeIcon, KeyIcon, MenuIcon, TeamIcon } from "./Icons";
import { SpsemsMark } from "./SpsemsMark";
import styles from "./ConsoleNav.module.css";

// Overview, Institutions and Setup codes are for upcoming screens.
const ITEMS = [
  { href: "/overview", label: "Overview", Icon: GridIcon },
  { href: "/institutions", label: "Institutions", Icon: HomeIcon },
  { href: "/setup-codes", label: "Setup codes", Icon: KeyIcon },
  { href: "/support", label: "Support", Icon: ChatIcon, count: openSupportCount },
  { href: "/audit-log", label: "Audit log", Icon: DocIcon },
  { href: "/team", label: "Team", Icon: TeamIcon },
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
          <SpsemsMark />
          <span className={styles.wordmark}>SPSEMS</span>
          <span className={styles.pill}>Console</span>
        </div>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls="console-menu"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <CloseIcon /> : <MenuIcon />}
          <span className={styles.srOnly}>{open ? "Close menu" : "Open menu"}</span>
        </button>
      </div>

      <div id="console-menu" className={styles.panel}>
        <ul className={styles.menu}>
          {ITEMS.map(({ href, label, Icon, count }) => {
            const current = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={`${styles.item} ${current ? styles.current : ""}`}
                  aria-current={current ? "page" : undefined}
                  onClick={close}
                >
                  <Icon />
                  <span className={styles.label}>{label}</span>
                  {count ? (
                    <span className={styles.count} aria-label={`${count} open`}>
                      {count}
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
