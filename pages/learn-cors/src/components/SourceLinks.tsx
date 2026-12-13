import type { SourceLink } from '../data/cors'

/** One "Sources:" line linking the sources for the claim above it. */
export function SourceLinks({ links }: { links: SourceLink[] }) {
  if (links.length === 0) return null
  return (
    <p className="source-links">
      Sources:{' '}
      {links.map((link, i) => (
        <span key={link.href}>
          {i > 0 && ', '}
          <a href={link.href}>{link.label}</a>
        </span>
      ))}
    </p>
  )
}
