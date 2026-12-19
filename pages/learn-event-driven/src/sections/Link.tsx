import type { ReactNode } from 'react'

/** A link to another section of this page, or to an anchor inside one: `to` is `section` or `section/anchor`. */
export function Link({ to, children }: { to: string; children: ReactNode }) {
  return <a href={`#/${to}`}>{children}</a>
}

/** A link to a primary source outside the page. */
export function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} rel="noreferrer">
      {children}
    </a>
  )
}
