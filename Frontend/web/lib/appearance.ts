/**
 * Appearance (BA): light / dark / system, and the ten colour schemes.
 * Each scheme is three colours, as drawn in its tile: the accent, the ink,
 * and the accent used in dark mode. Ledger is the default (tokens.css).
 */
export type Mode = "light" | "dark" | "system";

export type Scheme = { id: string; name: string; note: string; accent: string; ink: string; darkAccent: string };

export const SCHEMES: Scheme[] = [
  { id: "ledger", name: "Ledger", note: "Cool grey and ledger blue. The default.", accent: "#1D5FBF", ink: "#20252F", darkAccent: "#6EA2F2" },
  { id: "adire", name: "Adire", note: "Indigo from adire cloth, with deep violet ink.", accent: "#3F37A6", ink: "#1F1D33", darkAccent: "#A39CF5" },
  { id: "lagoon", name: "Lagoon", note: "Lagoon teal with deep sea-green ink.", accent: "#0B6B73", ink: "#172A2C", darkAccent: "#5CC9CF" },
  { id: "jacaranda", name: "Jacaranda", note: "Jacaranda purple with plum ink.", accent: "#6A3EA1", ink: "#251C30", darkAccent: "#C5A3F0" },
  { id: "high-contrast", name: "High Contrast", note: "Strong blue on black ink, for the clearest reading.", accent: "#0040C1", ink: "#000000", darkAccent: "#8DB6FF" },
  { id: "army", name: "Army Green", note: "Olive green with dark khaki ink.", accent: "#4B5A23", ink: "#1F2418", darkAccent: "#B5C27A" },
  { id: "harmattan", name: "Harmattan", note: "Dusty orange with warm brown ink.", accent: "#A2470D", ink: "#2A2119", darkAccent: "#F0965A" },
  { id: "hibiscus", name: "Hibiscus", note: "Hibiscus pink with dark plum ink.", accent: "#A3195B", ink: "#26202A", darkAccent: "#F28AB8" },
  { id: "graphite", name: "Graphite", note: "Neutral greys, no colour accent.", accent: "#2E3440", ink: "#1C1C1E", darkAccent: "#D7DAE0" },
  { id: "kente", name: "Kente", note: "Kente gold with dark bronze ink.", accent: "#755800", ink: "#221F14", darkAccent: "#E8C352" },
];

export const MODE_LABEL: Record<Mode, string> = { light: "Light", dark: "Dark", system: "Match my device" };

export const APPEARANCE_KEY = "spsems-appearance";

export type Appearance = { mode: Mode; scheme: string };
export const DEFAULT_APPEARANCE: Appearance = { mode: "system", scheme: "ledger" };

/**
 * Applies an appearance to <html>: data-theme for light/dark (tokens.css
 * already handles it), and a <style id="spsems-scheme"> with the scheme's
 * colours. Kept dependency-free: it is also inlined as the boot script.
 */
export function applyAppearance(a: Appearance, schemes: Scheme[]) {
  const root = document.documentElement;
  if (a.mode === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", a.mode);
  let tag = document.getElementById("spsems-scheme");
  const s = schemes.find((x) => x.id === a.scheme);
  if (!s || s.id === "ledger") {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = document.createElement("style");
    tag.id = "spsems-scheme";
    document.head.appendChild(tag);
  }
  const light = `--color-accent:${s.accent};--color-accent-soft:color-mix(in srgb,${s.accent} 10%,white);--color-ink:${s.ink}`;
  const dark = `--color-accent:${s.darkAccent};--color-accent-soft:color-mix(in srgb,${s.darkAccent} 18%,#111418)`;
  tag.textContent =
    `:root{${light}}` +
    `@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${dark}}}` +
    `:root[data-theme="dark"]{${dark}}`;
}

export function readAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    return raw ? { ...DEFAULT_APPEARANCE, ...JSON.parse(raw) } : DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

/** Inline script for the root layout: applies the saved appearance before first paint. */
export const APPEARANCE_BOOT = `(function(){try{var a=JSON.parse(localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)})||"null");if(a)(${applyAppearance.toString()})(a,${JSON.stringify(SCHEMES)})}catch(e){}})()`;
