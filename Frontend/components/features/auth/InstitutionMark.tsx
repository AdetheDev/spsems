import Image from "next/image";
import type { InstitutionTheme } from "@/lib/auth/theme";
import styles from "./InstitutionMark.module.css";

export function InstitutionMark({
  theme,
  large = false,
}: {
  theme: InstitutionTheme;
  large?: boolean;
}) {
  const size = large ? 112 : 28;

  if (theme.logoUrl) {
    return (
      <Image
        src={theme.logoUrl}
        alt={large ? `${theme.institutionName} logo` : ""}
        width={size}
        height={size}
        unoptimized
        className={large ? styles.large : styles.small}
      />
    );
  }

  return (
    <span
      className={`${styles.fallback} ${large ? styles.large : styles.small}`}
      aria-hidden="true"
    >
      {theme.shortName.slice(0, 2)}
    </span>
  );
}
