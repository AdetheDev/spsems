"use client";

import { useSyncExternalStore } from "react";
import { currentTheme, DEFAULT_THEME, onThemeChange, setTheme } from "@/lib/theme";
import { MoonIcon, SunIcon } from "./NavIcons";
import styles from "./ThemeToggle.module.css";

/** Light and dark switch for the side panel. `compact` (collapsed panel) shows just the icon. */
export function ThemeToggle({ compact }: { compact: boolean }) {
  const theme = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const dark = theme === "dark";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={`${styles.toggle} ${compact ? styles.compact : ""}`}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {dark ? <MoonIcon /> : <SunIcon />}
      <span className={styles.label}>Dark mode</span>
      <span className={styles.track} aria-hidden="true">
        <span className={styles.thumb} />
      </span>
    </button>
  );
}
