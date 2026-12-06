import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { Icon } from "@/components/ui/Icon";
import { SIGN_UP_ROLES } from "@/lib/accounts";
import form from "@/components/auth/authForm.module.css";
import styles from "@/components/auth/roles.module.css";

export const metadata: Metadata = { title: "Create account · SPSEMS" };

/** R0: pick a role before the sign-up form. */
export default function WhoAreYouPage() {
  return (
    <AuthShell plainOnPhone headline="Every final-year project, from proposal to clearance.">
      <div className={`${form.form} ${form.whoForm}`}>
        <div className={form.desktopOnly}>
          <Link href="/sign-in" className={styles.back}>
            <Icon name="back" size={18} />
            Sign in
          </Link>
        </div>
        <div className={`${form.phoneHeader} ${form.phoneOnly}`}>
          <Link href="/sign-in" className={form.iconButton} aria-label="Back to sign in">
            <Icon name="back" size={22} />
          </Link>
          <span>Create account</span>
        </div>
        <header className={form.heading}>
          <h1 className={form.title}>Who are you?</h1>
          <p className={form.subtitle}>This decides what you see after you sign in.</p>
        </header>
        <ul className={styles.cards}>
          {SIGN_UP_ROLES.map((r) => (
            <li key={r.role}>
              <Link href={`/create-account/${r.role}`} className={styles.card}>
                <span className={styles.cardIcon}>
                  <Icon name={r.icon} size={22} />
                </span>
                <span className={styles.cardText}>
                  <span className={styles.cardTitle}>{r.title}</span>
                  <span className={styles.cardBlurb}>{r.blurb}</span>
                </span>
                <Icon name="chevron" size={16} className={styles.cardChevron} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </AuthShell>
  );
}
