"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/badges";
import { Icon } from "@/components/ui/Icon";
import type { RoleShell } from "@/lib/nav";
import styles from "./Shell.module.css";

/** Bottom of the sidebar: who is signed in, with Profile and Sign out above it. */
export function AccountButton({ user, profileHref }: { user: RoleShell["user"]; profileHref: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={styles.account} ref={ref}>
      {open && (
        <div className={styles.accountMenu} id="account-menu">
          <div className={styles.signedIn}>
            <span className={styles.signedInLabel}>Signed in as</span>
            <span className={styles.signedInEmail}>{user.email}</span>
          </div>
          <hr className={styles.divider} />
          <Link href={profileHref} className={styles.menuItem} onClick={() => setOpen(false)}>
            <Icon name="user" size={18} />
            Profile
          </Link>
          <Link href="/sign-in" className={`${styles.menuItem} ${styles.signOut}`}>
            <Icon name="back" size={18} />
            Sign out
          </Link>
        </div>
      )}
      <button
        type="button"
        className={`${styles.me} ${open ? styles.meOpen : ""}`}
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => setOpen((o) => !o)}
      >
        <Avatar initials={user.initials} size={40} />
        <span className={styles.meText}>
          <span className={styles.meName}>{user.name}</span>
          <span className={styles.meDetail}>{user.detail}</span>
        </span>
        <Icon name="chevron" size={18} className={open ? styles.chevronDown : styles.chevronUp} />
      </button>
    </div>
  );
}
