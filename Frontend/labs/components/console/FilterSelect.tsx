import Image from "next/image";
import styles from "./FilterSelect.module.css";

/** 180px dropdown with the chevron icon, used for list filters. */
export function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.select}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span className={styles.chevron} aria-hidden="true">
        <Image src="/icons/chevron-down.svg" alt="" width={10.35} height={5.85} />
      </span>
    </div>
  );
}
