"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { api, redirectForAuthError } from "@/lib/api/client";
import type { CurrentUser } from "@/lib/types";
import styles from "./ConsoleNav.module.css";

const ITEMS = [
  { href: "/overview", label: "Overview" },
  { href: "/projects", label: "Projects" },
  { href: "/environments", label: "Environments" },
  { href: "/team", label: "Team and access" },
  { href: "/access-requests", label: "Access requests", countsRequests: true },
  { href: "/audit-log", label: "Audit log" },
  { href: "/settings", label: "Settings" },
];

type Props = { user: CurrentUser | null; pending: number };

export function ConsoleNav({ user, pending }: Props) {
  const pathname = usePathname();
  const [opening, setOpening] = useState(false);

  async function signOut(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    // Ends the session on the server too; go to sign-in whatever happens.
    await api("/auth/sign-out", { method: "POST" }).catch(() => {});
    // Full page load on purpose: drops anything cached for the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/sign-in");
  }

  /** One sign-in for both consoles: the SPSEMS console opens without asking for a password again. */
  async function openConsole(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    setOpening(true);
    try {
      const { url } = await api<{ url: string }>("/auth/handoff", { body: { to: "console" } });
      window.location.assign(url);
    } catch (err) {
      setOpening(false);
      redirectForAuthError(err);
    }
  }

  return (
    <nav className={styles.nav} aria-label="Console">
      <div className={styles.brand}>
        <Image src="/brand/ll-mark-nav.svg" alt="" width={16} height={25} priority />
        <span className={styles.wordmark}>LEGEND LABS</span>
      </div>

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

      {user?.consoleAccess ? (
        <a href="#spsems-console" className={`${styles.item} ${styles.switch}`} onClick={openConsole} aria-busy={opening}>
          <span className={styles.label}>{opening ? "Opening…" : "SPSEMS Console"}</span>
          <span aria-hidden="true">↗</span>
        </a>
      ) : null}

      <div className={styles.user}>
        <span className={styles.avatar} aria-hidden="true">
          {user?.initials ?? ""}
        </span>
        <Link href="/account" className={styles.who} aria-label={`Your account: ${user?.name ?? ""}`}>
          <span className={styles.name}>{user?.name ?? ""}</span>
          <span className={styles.role}>{user?.role ?? ""}</span>
        </Link>
        <Link href="/sign-in" className={styles.signOut} onClick={signOut}>
          Sign out
        </Link>
      </div>
    </nav>
  );
}
