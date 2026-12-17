/* eslint-disable @next/next/no-img-element -- served by our backend with the session cookie */
import styles from "./Avatar.module.css";

/** The person's photo, or their initials when there isn't one. */
export function Avatar({
  url,
  initials,
  size = 36,
  className = "",
}: {
  url?: string | null;
  initials: string;
  size?: number;
  className?: string;
}) {
  const box = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  return url ? (
    <img src={url} alt="" width={size} height={size} className={`${styles.avatar} ${className}`} style={box} />
  ) : (
    <span className={`${styles.avatar} ${styles.initials} ${className}`} style={box} aria-hidden="true">
      {initials}
    </span>
  );
}
