import Image from "next/image";
import Link from "next/link";
import styles from "./AuthForm.module.css";

export function BackLink({ href }: { href: string }) {
  return (
    <Link href={href} className={styles.back}>
      <span className={styles.backIcon} aria-hidden="true">
        <Image src="/icons/back.svg" alt="" width={6.75} height={12} />
      </span>
      Back
    </Link>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.notice}>
      <Image src="/brand/notice-dot.svg" alt="" width={8} height={14} />
      <p>{children}</p>
    </div>
  );
}
