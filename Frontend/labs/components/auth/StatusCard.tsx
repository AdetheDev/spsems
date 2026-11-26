import Image from "next/image";
import type { ReactNode } from "react";
import styles from "./StatusCard.module.css";

/** Icon art from Figma: each sits at a fixed offset inside a 30px box. */
const ICONS = {
  lock: { src: "/icons/lock.svg", width: 19.75, height: 23.5, left: 5.125, top: 3.875 },
  clock: { src: "/icons/clock.svg", width: 23.5, height: 23.5, left: 3.25, top: 3.25 },
} as const;

type Props = {
  icon: keyof typeof ICONS;
  /** "danger" is the red-tinted tile (no access); "neutral" is the grey one (session ended). */
  tone?: "danger" | "neutral";
  title: string;
  children: ReactNode;
};

/** Full page for the console's status screens: logo top-left, card centred below. */
export function StatusPage({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={styles.brand}>
        <Image src="/brand/ll-mark-small.svg" alt="" width={19} height={29.6875} priority />
        <span className={styles.wordmark}>LEGEND LABS</span>
      </div>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

/** Card frame + icon tile + title. Pass the body and actions as children. */
export function StatusCard({ icon, tone = "neutral", title, children }: Props) {
  const art = ICONS[icon];
  return (
    <div className={styles.card}>
      <div className={`${styles.icon} ${styles[tone]}`} aria-hidden="true">
        <span className={styles.iconBox}>
          <Image
            src={art.src}
            alt=""
            width={art.width}
            height={art.height}
            style={{ left: art.left, top: art.top }}
          />
        </span>
      </div>
      <h1 className={styles.title}>{title}</h1>
      {children}
    </div>
  );
}

export { styles as statusStyles };
