"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { api } from "@/lib/api/client";
import type { CurrentUser } from "@/lib/types";
import { Avatar } from "./Avatar";
import styles from "./ConsoleNav.module.css";

const ITEMS = [
  { href: "/overview", label: "Overview" },
  { href: "/projects", label: "Projects" },
  { href: "/tasks", label: "Tasks" },
  { href: "/environments", label: "Environments" },
  { href: "/team", label: "Team and access" },
  { href: "/access-requests", label: "Access requests", countsRequests: true },
  { href: "/audit-log", label: "Audit log" },
  { href: "/settings", label: "Settings" },
];

type Props = { user: CurrentUser | null; pending: number };

/** Sidebar on wide screens; a top bar with a menu button on narrow ones. */
export function ConsoleNav({ user, pending }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    // Ends the session on the server too; go to sign-in whatever happens.
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    // Full page load on purpose: drops anything cached for the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/sign-in");
  }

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
            const count = item.countsRequests ? pending : 0;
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

        <div className={styles.user}>
          <Avatar url={user?.avatarUrl} initials={user?.initials ?? ""} />
          <Link href="/profile" className={styles.who} aria-label={`Your profile: ${user?.name ?? ""}`} onClick={close}>
            <span className={styles.name}>{user?.username ? `@${user.username}` : (user?.name ?? "")}</span>
            <span className={styles.role}>{user && !user.username ? "Set a username" : (user?.role ?? "")}</span>
          </Link>
          <Link href="/sign-in" className={styles.signOut} onClick={signOut}>
            Sign out
          </Link>
        </div>
      </div>
    </nav>
  );
}
