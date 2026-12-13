// The theme lives in two places outside React: the data-theme attribute on <html>,
// which index.html sets before the first paint, and one localStorage key.

export type Theme = "light" | "dark";

const THEME_KEY = "otel-theme";

export function readDocumentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function applyDocumentTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

export function readStoredTheme(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
}

export function storeTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage may be blocked; the choice then lasts until reload.
  }
}
