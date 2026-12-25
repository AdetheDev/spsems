export type Theme = "light" | "dark";
export type Palette = "pine" | "cobalt" | "terracotta" | "indigo" | "sage" | "ink";
export type HeadingFont = "fraunces" | "instrument" | "grotesk";

/** Used until someone picks a mode in the appearance picker. */
export const DEFAULT_THEME: Theme = "light";
export const DEFAULT_PALETTE: Palette = "pine";
export const DEFAULT_FONT: HeadingFont = "fraunces";

export const PALETTES: { id: Palette; label: string; light: string; dark: string }[] = [
  { id: "pine", label: "Pine Teal", light: "#0f766e", dark: "#2dd4bf" },
  { id: "cobalt", label: "Apple Cobalt", light: "#0066ff", dark: "#4da3ff" },
  { id: "terracotta", label: "Terracotta", light: "#c83724", dark: "#f8715e" },
  { id: "indigo", label: "Royal Indigo", light: "#4338ca", dark: "#818cf8" },
  { id: "sage", label: "Forest Sage", light: "#1e6b4a", dark: "#4ade9c" },
  { id: "ink", label: "Graphite Ink", light: "#1c1b18", dark: "#f4f1ea" },
];

export const HEADING_FONTS: { id: HeadingFont; label: string; note: string }[] = [
  { id: "fraunces", label: "Fraunces", note: "Editorial serif" },
  { id: "instrument", label: "Instrument Sans", note: "Clean neo-grotesque" },
  { id: "grotesk", label: "Space Grotesk", note: "Geometric technical" },
];

const MODE_KEY = "theme";
const PALETTE_KEY = "spsems_palette";
const FONT_KEY = "spsems_heading_font";

const VALID_MODES = new Set<string>(["light", "dark"]);
const VALID_PALETTES = new Set<string>(PALETTES.map((p) => p.id));
const VALID_FONTS = new Set<string>(HEADING_FONTS.map((f) => f.id));

/**
 * Runs in <head> before first paint so saved appearance choices never flash the default look.
 */
export const THEME_SCRIPT = `try{var d=document.documentElement.dataset;var t=localStorage.getItem("${MODE_KEY}");if(t==="light"||t==="dark")d.theme=t;var p=localStorage.getItem("${PALETTE_KEY}");if(/^(pine|cobalt|terracotta|indigo|sage|ink)$/.test(p||""))d.palette=p;var f=localStorage.getItem("${FONT_KEY}");if(/^(fraunces|instrument|grotesk)$/.test(f||""))d.font=f;}catch(e){}`;

export const currentTheme = (): Theme => {
  const v = typeof document !== "undefined" ? document.documentElement.dataset.theme : undefined;
  return v && VALID_MODES.has(v) ? (v as Theme) : DEFAULT_THEME;
};

export const currentPalette = (): Palette => {
  const v = typeof document !== "undefined" ? document.documentElement.dataset.palette : undefined;
  return v && VALID_PALETTES.has(v) ? (v as Palette) : DEFAULT_PALETTE;
};

export const currentHeadingFont = (): HeadingFont => {
  const v = typeof document !== "undefined" ? document.documentElement.dataset.font : undefined;
  return v && VALID_FONTS.has(v) ? (v as HeadingFont) : DEFAULT_FONT;
};

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(MODE_KEY, theme);
  } catch {
    // Storage blocked: persists until reload.
  }
}

export function setPalette(palette: Palette) {
  document.documentElement.dataset.palette = palette;
  try {
    localStorage.setItem(PALETTE_KEY, palette);
  } catch {
    // Storage blocked: persists until reload.
  }
}

export function setHeadingFont(font: HeadingFont) {
  document.documentElement.dataset.font = font;
  try {
    localStorage.setItem(FONT_KEY, font);
  } catch {
    // Storage blocked: persists until reload.
  }
}

/** Calls back when theme, palette, or heading font changes here or in another tab. */
export function onThemeChange(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme", "data-palette", "data-font"] });
  const fromOtherTab = (e: StorageEvent) => {
    if (e.key === MODE_KEY && e.newValue && VALID_MODES.has(e.newValue)) {
      document.documentElement.dataset.theme = e.newValue;
    } else if (e.key === PALETTE_KEY && e.newValue && VALID_PALETTES.has(e.newValue)) {
      document.documentElement.dataset.palette = e.newValue;
    } else if (e.key === FONT_KEY && e.newValue && VALID_FONTS.has(e.newValue)) {
      document.documentElement.dataset.font = e.newValue;
    }
  };
  window.addEventListener("storage", fromOtherTab);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", fromOtherTab);
  };
}
