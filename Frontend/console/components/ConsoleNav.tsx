"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import type { CurrentUser } from "@/lib/types";
import { ChatIcon, CloseIcon, DocIcon, GridIcon, HomeIcon, KeyIcon, MenuIcon, TeamIcon } from "./Icons";
import { SpsemsMark } from "./SpsemsMark";
import styles from "./ConsoleNav.module.css";

const ITEMS = [
  { href: "/overview", label: "Overview", Icon: GridIcon },
  { href: "/institutions", label: "Institutions", Icon: HomeIcon },
  { href: "/setup-codes", label: "Setup codes", Icon: KeyIcon },
  { href: "/support", label: "Support", Icon: ChatIcon, countsSupport: true },
  { href: "/audit-log", label: "Audit log", Icon: DocIcon },
  { href: "/team", label: "Team", Icon: TeamIcon },
];

type Props = { user: CurrentUser; openSupport: number };

/** Sidebar on wide screens; a top bar with a menu button on narrow ones. */
export function ConsoleNav({ user, openSupport }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const [opening, setOpening] = useState(false);

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    // Ends the session on the server too; go to sign-in whatever happens.
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    // Full page load on purpose: drops anything cached for the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/sign-in");
  }

  /** One sign-in for both consoles: Legend Labs opens without asking for a password again. */
  async function openLabs(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    setOpening(true);
    try {
      const { url } = await api<{ url: string }>("/auth/handoff", { body: { to: "labs" } });
      window.location.assign(url);
    } catch (err) {
      setOpening(false);
      redirectForAuthError(err);
    }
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
          {ITEMS.map(({ href, label, Icon, countsSupport }) => {
            const count = countsSupport ? openSupport : 0;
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

        {user.labsAccess ? (
          <a href="#legend-labs" className={styles.item} onClick={openLabs} aria-busy={opening}>
            <GridIcon />
            <span className={styles.label}>{opening ? "Opening…" : "Legend Labs"}</span>
            <span aria-hidden="true">↗</span>
          </a>
        ) : null}

        <div className={styles.user}>
          <span className={styles.avatar} aria-hidden="true">
            {user.initials}
          </span>
          <Link href="/account" className={styles.who} aria-label={`Your account: ${user.name}`}>
            <span className={styles.name}>{user.name}</span>
            <span className={styles.role}>{user.role}</span>
          </Link>
          <Link href="/sign-in" className={styles.signOut} onClick={signOut}>
            Sign out
          </Link>
        </div>
      </div>
    </nav>
  );
}
