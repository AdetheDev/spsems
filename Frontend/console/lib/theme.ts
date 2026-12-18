export type Theme = "light" | "dark";

/** Used until someone picks one with the switch in the side panel. */
export const DEFAULT_THEME: Theme = "light";

const KEY = "theme";

/**
 * Runs in <head> before anything is drawn, so a saved choice never flashes the other theme.
 * globals.css has the colours for each `data-theme`.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export const currentTheme = (): Theme => (document.documentElement.dataset.theme as Theme | undefined) ?? DEFAULT_THEME;

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
}

/** Calls back when the theme changes here or in another tab. */
export function onThemeChange(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  const fromOtherTab = (e: StorageEvent) => {
    if (e.key === KEY && (e.newValue === "light" || e.newValue === "dark"))
      document.documentElement.dataset.theme = e.newValue;
  };
  window.addEventListener("storage", fromOtherTab);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", fromOtherTab);
  };
}
