import type { ReactNode } from 'react'
import { section } from '../sections'

/** A section with a linkable heading and the goals it serves. */
export function Section({ id, children }: { id: string; children: ReactNode }) {
  const s = section(id)
  return (
    <section id={id} className="section" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>
        <a href={`#${id}`}>{s.heading}</a>
      </h2>
      {s.goals.length > 0 && <p className="goal-tag">Goal {s.goals.join(', ')}</p>}
      {children}
    </section>
  )
}
