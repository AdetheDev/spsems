import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import styles from "./authForm.module.css";

/**
 * Native select with the Figma chevron (18px, ink-muted).
 * "down" opens a dropdown (Programme); "right" opens a list (Department, Title…).
 * Pass `display` to draw a custom value (e.g. bold code + muted name); the real
 * select then sits invisibly on top so keyboard and screen readers still work.
 */
export function Select({
  chevron = "right",
  display,
  className,
  children,
  ...props
}: ComponentProps<"select"> & { chevron?: "down" | "right"; display?: ReactNode }) {
  return (
    <div className={`${styles.selectWrap} ${display ? styles.selectCustom : ""} ${className ?? ""}`}>
      {display && (
        <span className={styles.selectDisplay} aria-hidden="true">
          {display}
        </span>
      )}
      <select {...props} className={`${styles.input} ${styles.select}`}>
        {children}
      </select>
      <Icon name="chevron" size={18} className={chevron === "down" ? styles.chevronDown : styles.chevronRight} />
    </div>
  );
}
