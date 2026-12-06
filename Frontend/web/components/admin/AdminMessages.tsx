import Link from "next/link";
import { Avatar } from "@/components/ui/badges";
import { THREADS } from "@/lib/admin";
import styles from "./AdminMessages.module.css";

/**
 * AP15 Admin / Messages: help requests from students and supervisors, newest
 * first, unread ones dotted. (No desktop frame yet: the same list, narrower.)
 */
export function AdminMessages() {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Messages</h1>
        <p className={styles.lede}>Help requests from students and supervisors. Group notices come from the coordinator.</p>
      </header>
      <ul className={styles.threads}>
        {THREADS.map((t) => (
          <li key={t.id}>
            <Link href={`/admin/messages/${t.id}`} className={styles.thread}>
              <span className={styles.avatar}>
                <Avatar initials={t.initials} tone={t.tone} />
              </span>
              <span className={styles.copy}>
                <span className={styles.name}>{t.name}</span>
                <span className={styles.preview}>{t.preview}</span>
              </span>
              <span className={styles.time}>{t.time}</span>
              {t.unread && (
                <span className={styles.unread}>
                  <span className="sr-only">Unread</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
