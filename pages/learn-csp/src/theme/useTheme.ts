import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";

// The inline script in index.html reads the same key and accepts the same values before first paint.
const STORAGE_KEY = "learn-csp-theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function readStoredTheme(): Theme | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

function readSystemTheme(): Theme {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/**
 * Follows the system setting until the reader picks a theme; the pick is stored and
 * mirrored onto <html data-theme>. The inline script in index.html applies it before paint.
 */
export function useTheme() {
  const [chosenTheme, setChosenTheme] = useState<Theme | null>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<Theme>(readSystemTheme);

  useEffect(() => {
    const mediaQuery = window.matchMedia(DARK_QUERY);
    const onChange = () => setSystemTheme(mediaQuery.matches ? "dark" : "light");
    mediaQuery.addEventListener("change", onChange);
    // The setting may have changed between the first render and this subscription.
    onChange();
    return () => mediaQuery.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (chosenTheme) document.documentElement.dataset.theme = chosenTheme;
    else delete document.documentElement.dataset.theme;
  }, [chosenTheme]);

  const resolved = chosenTheme ?? systemTheme;

  const toggle = useCallback(() => {
    const next: Theme = resolved === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable (private mode); the choice then lasts for this visit.
    }
    setChosenTheme(next);
  }, [resolved]);

  return { resolved, toggle };
}
