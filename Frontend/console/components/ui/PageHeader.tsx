import Link from "next/link";
import type { ReactNode } from "react";
import ui from "./ui.module.css";

type Props = {
  title: string;
  subtitle?: string;
  /** A link back to the parent page, shown above the title. */
  back?: { href: string; label: string };
  actions?: ReactNode;
};

export function PageHeader({ title, subtitle, back, actions }: Props) {
  return (
    <header className={ui.header}>
      <div className={ui.titleBlock}>
        {back ? (
          <Link href={back.href} className={ui.crumb}>
            ← {back.label}
          </Link>
        ) : null}
        <h1 className={ui.title}>{title}</h1>
        {subtitle ? <p className={ui.subtitle}>{subtitle}</p> : null}
      </div>
      {actions ? <div className={ui.actions}>{actions}</div> : null}
    </header>
  );
}
