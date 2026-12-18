"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { api } from "@/lib/api/client";
import type { CurrentUser } from "@/lib/types";
import { Avatar } from "./profile/Avatar";
import { ChatIcon, CloseIcon, DocIcon, GridIcon, HomeIcon, KeyIcon, MenuIcon, SignOutIcon, TaskIcon, TeamIcon } from "./Icons";
import { NAV_COOKIE } from "@/lib/nav";
import { SpsemsMark } from "./SpsemsMark";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./ConsoleNav.module.css";

const ITEMS = [
  { href: "/overview", label: "Overview", Icon: GridIcon },
  { href: "/institutions", label: "Institutions", Icon: HomeIcon },
  { href: "/setup-codes", label: "Setup codes", Icon: KeyIcon },
  { href: "/support", label: "Support", Icon: ChatIcon, countsSupport: true },
  { href: "/tasks", label: "Tasks", Icon: TaskIcon },
  { href: "/audit-log", label: "Audit log", Icon: DocIcon },
  { href: "/team", label: "Team", Icon: TeamIcon },
];

type Props = { user: CurrentUser; openSupport: number; startCollapsed: boolean };

/**
 * Sidebar on wide screens, which collapses to just its icons; a top bar with a menu button on
 * narrow ones.
 */
export function ConsoleNav({ user, openSupport, startCollapsed }: Props) {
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
      <SpsemsMark />
      <span className={styles.wordmark}>SPSEMS</span>
      <span className={styles.pill}>Console</span>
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
          aria-label="SPSEMS Console side panel"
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
          {open ? <CloseIcon /> : <MenuIcon />}
          <span className={styles.srOnly}>{open ? "Close menu" : "Open menu"}</span>
        </button>
      </div>

      <div id="console-menu" className={styles.panel}>
        <ul className={styles.menu}>
          {ITEMS.map(({ href, label, Icon, countsSupport }) => {
            const count = countsSupport ? openSupport : 0;
            const current = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={`${styles.item} ${current ? styles.current : ""}`}
                  aria-current={current ? "page" : undefined}
                  title={collapsed ? label : undefined}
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

        <ThemeToggle compact={collapsed} />

        <div className={styles.user}>
          <Link
            href="/profile"
            className={styles.who}
            aria-label={`Your profile: ${user.name}`}
            title={collapsed ? "Your profile" : undefined}
            onClick={close}
          >
            <Avatar url={user.avatarUrl} initials={user.initials} />
            <span className={styles.whoText}>
              <span className={styles.name}>{user.username ? `@${user.username}` : user.name}</span>
              <span className={styles.role}>{user.username ? user.role : "Set a username"}</span>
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
