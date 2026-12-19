import type { ReactNode } from "react";

/** A link to a primary source outside this page. */
export function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="ext">
      {children}
    </a>
  );
}

/** A shell session or file excerpt; a label names it as a figure. Lines wrap, so nothing scrolls sideways on a phone. */
export function Code({ children, label }: { children: string; label?: string }) {
  return (
    <pre className="code" role={label ? "figure" : undefined} aria-label={label}>
      <code>{children}</code>
    </pre>
  );
}

/**
 * A button that can be unavailable. It stays focusable (aria-disabled, not disabled), so keyboard
 * focus is not lost when it becomes unavailable, and a press while unavailable does nothing.
 */
export function ActionButton({
  available,
  hintId,
  onAction,
  children,
}: {
  available: boolean;
  /** Id of the text that says when the button becomes available. */
  hintId?: string;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-disabled={!available}
      aria-describedby={available ? undefined : hintId}
      onClick={() => {
        if (available) onAction();
      }}
    >
      {children}
    </button>
  );
}

/** Where the page simplifies, or where behaviour depends on the setup. */
export function Simplified({ children }: { children: ReactNode }) {
  return <p className="simplified">Simplified: {children}</p>;
}
