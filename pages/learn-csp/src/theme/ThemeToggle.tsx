import type { Theme } from "./useTheme";

interface Props {
  resolved: Theme;
  onToggle: () => void;
}

/** Switches between light and dark. The label names the theme it switches to. */
export function ThemeToggle({ resolved, onToggle }: Props) {
  const next = resolved === "dark" ? "light" : "dark";
  return (
    <button type="button" className="theme-toggle" onClick={onToggle}>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        {next === "dark" ? (
          <path d="M20 13.5A8 8 0 1 1 10.5 4a6.5 6.5 0 0 0 9.5 9.5Z" fill="currentColor" />
        ) : (
          <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="12" cy="12" r="4" fill="currentColor" />
            <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" />
          </g>
        )}
      </svg>
      <span>{next === "dark" ? "Dark theme" : "Light theme"}</span>
    </button>
  );
}
