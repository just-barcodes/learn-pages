import { useEffect, useLayoutEffect, useState } from "react";

export type Theme = "light" | "dark";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Follows the system setting until the switch pins a theme for this visit. */
export function useTheme() {
  const [system, setSystem] = useState<Theme>(() =>
    matchMedia(DARK_QUERY).matches ? "dark" : "light",
  );
  const [pinned, setPinned] = useState<Theme | null>(null);

  useEffect(() => {
    const mq = matchMedia(DARK_QUERY);
    const onChange = () => setSystem(mq.matches ? "dark" : "light");
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const theme = pinned ?? system;
  // Layout effect: set the theme before the first paint, so a dark system shows no light frame.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return { theme, toggle: () => setPinned(theme === "dark" ? "light" : "dark") };
}
