"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  currentHeadingFont,
  currentPalette,
  currentTheme,
  DEFAULT_FONT,
  DEFAULT_PALETTE,
  DEFAULT_THEME,
  HEADING_FONTS,
  onThemeChange,
  PALETTES,
  setHeadingFont,
  setPalette,
  setTheme,
} from "@/lib/theme";
import { MoonIcon, PaletteIcon, SunIcon } from "./NavIcons";
import styles from "./ThemeToggle.module.css";

function useAppearance() {
  const mode = useSyncExternalStore(onThemeChange, currentTheme, () => DEFAULT_THEME);
  const palette = useSyncExternalStore(onThemeChange, currentPalette, () => DEFAULT_PALETTE);
  const font = useSyncExternalStore(onThemeChange, currentHeadingFont, () => DEFAULT_FONT);
  return { mode, palette, font };
}

/** Single-click light/dark icon toggle for the top utility bar. */
export function ThemeToggle() {
  const { mode } = useAppearance();
  const dark = mode === "dark";
  return (
    <button
      type="button"
      className={styles.iconBtn}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

function PickerControls() {
  const { mode, palette, font } = useAppearance();
  const dark = mode === "dark";

  return (
    <>
      <div className={styles.group}>
        <span className={styles.groupLabel}>Mode</span>
        <div className={styles.modeRow} role="group" aria-label="Appearance mode">
          <button type="button" className={styles.modeBtn} aria-pressed={!dark} onClick={() => setTheme("light")}>
            <SunIcon /> Light
          </button>
          <button type="button" className={styles.modeBtn} aria-pressed={dark} onClick={() => setTheme("dark")}>
            <MoonIcon /> Dark
          </button>
        </div>
      </div>

      <div className={styles.group}>
        <span className={styles.groupLabel}>Colour theme</span>
        <div className={styles.swatchGrid} role="group" aria-label="Colour theme">
          {PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={styles.swatchBtn}
              aria-pressed={palette === p.id}
              onClick={() => setPalette(p.id)}
            >
              <span className={styles.swatchDot} style={{ background: dark ? p.dark : p.light }} aria-hidden="true" />
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={styles.group}>
        <span className={styles.groupLabel}>Heading font</span>
        <div className={styles.fontList} role="group" aria-label="Heading font">
          {HEADING_FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={styles.fontBtn}
              aria-pressed={font === f.id}
              onClick={() => setHeadingFont(f.id)}
            >
              <span>{f.label}</span>
              <span className={styles.fontNote}>{f.note}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

/** Compact popover trigger in the sidebar footer (6 themes, light/dark, 3 heading fonts). */
export function ThemePicker({ collapsed = false }: { collapsed?: boolean }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className={`${styles.pickerWrap} ${collapsed ? styles.pickerCollapsed : ""}`}>
      <button
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Appearance & themes"
        onClick={() => setOpen((o) => !o)}
      >
        <PaletteIcon />
        <span className={styles.triggerLabel}>Appearance</span>
        <span className={styles.dot} aria-hidden="true" />
      </button>

      {open ? (
        <div className={styles.popover} role="dialog" aria-label="Appearance settings">
          <PickerControls />
        </div>
      ) : null}
    </div>
  );
}

/** Inline Appearance section shown on /profile. Saved per device in localStorage. */
export function AppearanceCard() {
  return (
    <section className={styles.card} aria-labelledby="appearance-heading">
      <div className={styles.cardHeader}>
        <h2 id="appearance-heading" className={styles.cardTitle}>
          Appearance
        </h2>
        <span className={styles.cardHint}>Saved on this device</span>
      </div>
      <div className={styles.cardBody}>
        <PickerControls />
      </div>
    </section>
  );
}
