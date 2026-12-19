import type { ReactNode } from 'react'

/** One flow on the board: a sender, an arrow, a label card saying what travels, an arrow and the receivers. */
export function FlowPath({
  sender,
  label,
  receivers,
  downReceiver,
}: {
  sender: string
  /** The label card's content. */
  label: ReactNode
  receivers: readonly string[]
  /** A receiver drawn as down: dashed and labelled, not colour alone. */
  downReceiver?: string
}) {
  return (
    <div className="flow-path">
      <span className="flow-node">{sender}</span>
      <span className="flow-arrow" aria-hidden="true">
        →
      </span>
      <span className="label-card flow-message">{label}</span>
      <span className="flow-arrow" aria-hidden="true">
        →
      </span>
      {/* list-style: none drops the list role in some WebKit builds; role="list" keeps it. */}
      {/* oxlint-disable-next-line jsx-a11y/no-redundant-roles */}
      <ul className="flow-receivers" role="list">
        {receivers.map((r) => {
          const isDown = r === downReceiver
          return (
            <li key={r} className={isDown ? 'flow-node is-down' : 'flow-node'}>
              {isDown ? `${r} (down)` : r}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
