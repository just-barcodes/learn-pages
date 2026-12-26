import type { ReactNode } from 'react'

/** Lets a wide table scroll in its own frame on a phone. The frame is focusable so it scrolls by keyboard. */
export function TableFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must be focusable (WCAG 2.1.1)
    <section className="table-frame" aria-label={label} tabIndex={0}>
      {children}
    </section>
  )
}
