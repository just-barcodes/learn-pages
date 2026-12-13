import { useEffect, useRef, useState } from "react";
import {
  applyDocumentTheme,
  readDocumentTheme,
  readStoredTheme,
  storeTheme,
  type Theme,
} from "./themeStorage.adapter";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Follows the system setting until the reader picks a theme by hand. index.html sets the first value. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readDocumentTheme);
  // Set by a manual switch, so the choice holds even when storage is blocked.
  const pickedByHand = useRef(false);

  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    const onChange = () => {
      if (pickedByHand.current || readStoredTheme()) return;
      const next = query.matches ? "dark" : "light";
      applyDocumentTheme(next);
      setTheme(next);
    };
    query.addEventListener("change", onChange);
    // The system setting may have changed between the first render and this subscription.
    onChange();
    return () => query.removeEventListener("change", onChange);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    pickedByHand.current = true;
    applyDocumentTheme(next);
    storeTheme(next);
    setTheme(next);
  };

  return { theme, toggleTheme };
}
