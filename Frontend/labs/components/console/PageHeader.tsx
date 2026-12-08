import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./PageHeader.module.css";

type Crumb = { href: string; label: string };

type Props = {
  title: string;
  subtitle: string;
  /** Parent pages shown above the title; the current page (title) is added at the end. */
  breadcrumb?: Crumb[];
  /** Shows a "Sample data" pill, for a page that isn't on live data yet. */
  sample?: boolean;
  /** Action buttons on the right, e.g. "New project". */
  actions?: ReactNode;
};

export function PageHeader({ title, subtitle, breadcrumb, sample = false, actions }: Props) {
  return (
    <header className={styles.header}>
      <div className={styles.titleBlock}>
        {breadcrumb?.length ? (
          <nav aria-label="Breadcrumb">
            <ol className={styles.breadcrumb}>
              {breadcrumb.map((crumb) => (
                <li key={crumb.href}>
                  <Link href={crumb.href} className={styles.crumbLink}>
                    {crumb.label}
                  </Link>
                  <span className={styles.crumbChevron} aria-hidden="true">
                    <Image src="/icons/chevron-right-sm.svg" alt="" width={5.86667} height={10.5333} />
                  </span>
                </li>
              ))}
              <li aria-current="page">{title}</li>
            </ol>
          </nav>
        ) : null}
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{title}</h1>
          {sample ? <span className={styles.samplePill}>Sample data</span> : null}
        </div>
        <p className={styles.subtitle}>{subtitle}</p>
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}
