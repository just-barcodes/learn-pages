import type { ReactNode } from "react";

export function Note({ label = "Note", children }: { label?: string; children: ReactNode }) {
  return (
    <aside className="note" aria-label={label}>
      <span className="note__label" aria-hidden="true">
        {label}
      </span>
      <div>{children}</div>
    </aside>
  );
}
