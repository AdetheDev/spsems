"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { api } from "@/lib/api/client";
import { NAV_COOKIE } from "@/lib/nav";
import type { CurrentUser } from "@/lib/types";
import { Avatar } from "./Avatar";
import {
  PersonAddIcon,
  DocIcon,
  FolderIcon,
  GridIcon,
  ServerIcon,
  SignOutIcon,
  SlidersIcon,
  TaskIcon,
  TeamIcon,
} from "./NavIcons";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./ConsoleNav.module.css";

const ITEMS = [
  { href: "/overview", label: "Overview", Icon: GridIcon },
  { href: "/projects", label: "Projects", Icon: FolderIcon },
  { href: "/tasks", label: "Tasks", Icon: TaskIcon },
  { href: "/environments", label: "Environments", Icon: ServerIcon },
  { href: "/team", label: "Team and access", Icon: TeamIcon },
  { href: "/access-requests", label: "Access requests", Icon: PersonAddIcon, countsRequests: true },
  { href: "/audit-log", label: "Audit log", Icon: DocIcon },
  { href: "/settings", label: "Settings", Icon: SlidersIcon },
];

type Props = { user: CurrentUser | null; pending: number; startCollapsed: boolean };

/**
 * Sidebar on wide screens, which collapses to just its icons; a top bar with a menu button on
 * narrow ones.
 */
export function ConsoleNav({ user, pending, startCollapsed }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(startCollapsed);
  const close = () => setOpen(false);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    // A cookie, so the server draws the panel at the right width on the next visit.
    document.cookie = `${NAV_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    // Ends the session on the server too; go to sign-in whatever happens.
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    // Full page load on purpose: drops anything cached for the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/sign-in");
  }

  const brand = (
    <>
      <Image src="/brand/ll-mark-nav.svg" alt="" width={16} height={25} priority />
      <span className={styles.wordmark}>LEGEND LABS</span>
    </>
  );

  return (
    <nav
      className={`${styles.nav} ${open ? styles.open : ""} ${collapsed ? styles.collapsed : ""}`}
      aria-label="Console"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className={styles.bar}>
        {/* Wide screens: the logo collapses and expands the panel. Narrow ones use the menu button. */}
        <button
          type="button"
          className={`${styles.brand} ${styles.brandButton}`}
          aria-expanded={!collapsed}
          aria-controls="console-menu"
          aria-label="Legend Labs side panel"
          title={collapsed ? "Expand side panel" : "Collapse side panel"}
          onClick={toggleCollapsed}
        >
          {brand}
        </button>
        <div className={`${styles.brand} ${styles.brandPlain}`}>{brand}</div>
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
            const count = item.countsRequests ? pending : 0;
            const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`${styles.item} ${current ? styles.current : ""}`}
                  aria-current={current ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  onClick={close}
                >
                  <item.Icon />
                  <span className={styles.label}>{item.label}</span>
                  {count ? (
                    <span className={styles.count} aria-label={`${count} pending`}>
                      {count}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>

        <ThemeToggle compact={collapsed} />

        <div className={styles.user}>
          <Link
            href="/profile"
            className={styles.who}
            aria-label={`Your profile: ${user?.name ?? ""}`}
            title={collapsed ? "Your profile" : undefined}
            onClick={close}
          >
            <Avatar url={user?.avatarUrl} initials={user?.initials ?? ""} />
            <span className={styles.whoText}>
              <span className={styles.name}>{user?.username ? `@${user.username}` : (user?.name ?? "")}</span>
              <span className={styles.role}>{user && !user.username ? "Set a username" : (user?.role ?? "")}</span>
            </span>
          </Link>
          <Link href="/sign-in" className={styles.signOut} onClick={signOut} title={collapsed ? "Sign out" : undefined}>
            <SignOutIcon />
            <span className={styles.label}>Sign out</span>
          </Link>
        </div>
      </div>
    </nav>
  );
}
