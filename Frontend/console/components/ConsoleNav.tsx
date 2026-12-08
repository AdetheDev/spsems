"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import { api } from "@/lib/api/client";
import type { CurrentUser } from "@/lib/types";
import { ChatIcon, DocIcon, GridIcon, HomeIcon, KeyIcon, TeamIcon } from "./Icons";
import { SpsemsMark } from "./SpsemsMark";
import styles from "./ConsoleNav.module.css";

// Overview, Institutions, Setup codes and the Support list are upcoming screens.
const ITEMS = [
  { href: "/overview", label: "Overview", Icon: GridIcon },
  { href: "/institutions", label: "Institutions", Icon: HomeIcon },
  { href: "/setup-codes", label: "Setup codes", Icon: KeyIcon },
  { href: "/support", label: "Support", Icon: ChatIcon, countsSupport: true },
  { href: "/audit-log", label: "Audit log", Icon: DocIcon },
  { href: "/team", label: "Team", Icon: TeamIcon },
];

type Props = { user: CurrentUser; openSupport: number };

export function ConsoleNav({ user, openSupport }: Props) {
  const pathname = usePathname();

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    // Ends the session on the server too; go to sign-in whatever happens.
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    // Full page load on purpose: drops anything cached for the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/sign-in");
  }

  return (
    <nav className={styles.nav} aria-label="Console">
      <div className={styles.brand}>
        <SpsemsMark />
        <span className={styles.wordmark}>SPSEMS</span>
        <span className={styles.pill}>Console</span>
      </div>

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
          {user.initials}
        </span>
        <span className={styles.who}>
          <span className={styles.name}>{user.name}</span>
          <span className={styles.role}>{user.role}</span>
        </span>
        <Link href="/sign-in" className={styles.signOut} onClick={signOut}>
          Sign out
        </Link>
      </div>
    </nav>
  );
}
