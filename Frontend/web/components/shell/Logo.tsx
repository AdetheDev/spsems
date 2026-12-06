import styles from "./Shell.module.css";

/**
 * SPSEMS mark: the four project stages as dots joined by a line, last one in ink.
 * Geometry copied from the sidebar logo in Figma (8px nodes, 6x2 links, 14px apart).
 */
export function Logo() {
  return (
    <span className={styles.logo}>
      <svg width="50" height="8" viewBox="0 0 50 8" aria-hidden="true">
        <rect x="8" y="3" width="6" height="2" fill="var(--color-accent)" />
        <rect x="22" y="3" width="6" height="2" fill="var(--color-accent)" />
        <rect x="36" y="3" width="6" height="2" fill="var(--color-accent)" />
        <circle cx="4" cy="4" r="4" fill="var(--color-accent)" />
        <circle cx="18" cy="4" r="4" fill="var(--color-accent)" />
        <circle cx="32" cy="4" r="4" fill="var(--color-accent)" />
        <circle cx="46" cy="4" r="4" fill="var(--color-ink)" />
      </svg>
      <span className={styles.wordmark}>SPSEMS</span>
    </span>
  );
}
