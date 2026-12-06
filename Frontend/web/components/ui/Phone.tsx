import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import styles from "./Phone.module.css";

/**
 * Phone nav bar (56px): back arrow and the screen title. Shown at 767px and
 * narrower; desktop screens keep their own back link and page header.
 * Pages that show it have no tab bar (AP6, AP9, AP11, AP12, AP16).
 */
export function PhoneNav({ href, title, label = "Back" }: { href: string; title: string; label?: string }) {
  return (
    <div className={styles.nav} data-hide-tabs>
      <Link href={href} className={styles.back} aria-label={label}>
        <Icon name="back" size={22} />
      </Link>
      <span className={styles.navTitle}>{title}</span>
    </div>
  );
}

/** Phone page title and the line under it (AP7, AP15). */
export function PhoneHead({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <div className={styles.head}>
      {title && <h1 className={styles.title}>{title}</h1>}
      {children && <p className={styles.lede}>{children}</p>}
    </div>
  );
}

/** Action pinned to the bottom of phone screens (on the ground colour, no border). */
export function PhoneFooter({ children }: { children: ReactNode }) {
  return (
    <div className={styles.footer} data-phone-footer>
      {children}
    </div>
  );
}

/** Content shown only on phones / only on wider screens. */
export function PhoneOnly({ children }: { children: ReactNode }) {
  return <div className={styles.phoneOnly}>{children}</div>;
}
export function WideOnly({ children }: { children: ReactNode }) {
  return <div className={styles.wideOnly}>{children}</div>;
}

export const phone = styles;
