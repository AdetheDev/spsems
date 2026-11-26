import Image from "next/image";
import styles from "./SearchBox.module.css";

/** 320px search field with the magnifier icon, used on Projects and Audit log. */
export function SearchBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.search}>
      <span className={styles.icon} aria-hidden="true">
        <Image src="/icons/search.svg" alt="" width={12.975} height={12.975} />
      </span>
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
