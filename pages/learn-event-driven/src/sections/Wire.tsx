import { Fragment } from 'react'
import { ScrollFrame } from '../Table'

/** A line of a wire or code block; `{ comment }` lines are dimmed. */
export type WireLine = string | { comment: string }

/** A literal block (headers, records, streams) that keeps its spacing and scrolls inside its own frame. */
export function Wire({ label, lines }: { label: string; lines: WireLine[] }) {
  return (
    <ScrollFrame label={label} className="wire">
      <pre>
        {lines.map((line, i) => (
          <Fragment key={i}>
            {i > 0 && '\n'}
            {typeof line === 'string' ? line : <span className="wire-comment">{line.comment}</span>}
          </Fragment>
        ))}
      </pre>
    </ScrollFrame>
  )
}
