import type { ReactNode } from "react";

/** A link to a primary source. Opens in a new tab and is underlined, so it reads as a link in muted text. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="external-link" href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}
