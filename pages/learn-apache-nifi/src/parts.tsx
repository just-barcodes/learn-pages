import type { ReactNode } from 'react'
import { count, expires, fmtBytes, fmtCount, isFull, queuedBytes, type Batch, type Config, type ConnId } from './flow'
import {
  ARCHITECTURE_LINK,
  ARCHITECTURE_NOTE,
  COMPARISON_COLS,
  COMPARISON_ROWS,
  GOALS,
  NIFI2_ROWS,
  PITFALLS,
  PLACEHOLDER,
  PROVENANCE_COLS,
  PROVENANCE_ROWS,
  SCOPE_IN,
  SCOPE_OUT,
  VERSIONING_ROWS,
  type Section,
} from './content'

export function Draft() {
  return <span className="draft-label">Draft</span>
}

export function GoalList() {
  return (
    <>
      <Draft />
      <ol className="goals">
        {GOALS.map((g) => (
          <li key={g}>{g}</li>
        ))}
      </ol>
    </>
  )
}

export function GoalTags({ section }: { section: Section }) {
  if (section.goals.length === 0) return null
  return <span className="goal-tags">Goal {section.goals.map((g) => g + 1).join(', ')}</span>
}

export function Scope() {
  return (
    <>
      <p>
        <Draft />
        {SCOPE_IN}
      </p>
      <Draft />
      <ul className="scope-out">
        {SCOPE_OUT.map((s) => (
          <li key={s.text}>
            {s.text}{' '}
            {s.href && (
              <a href={s.href} rel="noreferrer">
                {s.link}
              </a>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

/** Mockup bar colours: low up to 60 %, mid to 85 %, high above. The percentage is always shown too. */
function fillLevel(pct: number) {
  if (pct > 85) return 'high'
  if (pct > 60) return 'mid'
  return 'low'
}

/** Shows 100 % or more only when the threshold is reached, so the bar never says full while the queue is not. */
function percent(value: number, threshold: number) {
  const pct = (value / threshold) * 100
  return value >= threshold ? Math.floor(pct) : Math.min(99, Math.floor(pct))
}

/** A connection label in NiFi's form: name, "Queued 8,412 (812 MB)" and one bar per threshold. */
export function QueueLabel({ conn, batches, config }: { conn: ConnId; batches: Batch[]; config: Config }) {
  const n = count(batches)
  const bytes = queuedBytes(conn, batches)
  const bars = [
    { label: 'objects', pct: percent(n, config.countThreshold) },
    { label: 'size', pct: percent(bytes, config.sizeThreshold) },
  ]
  const expiring = expires(conn, config)
  return (
    <div className={`queue ${isFull(conn, batches, config) ? 'is-full' : ''}`}>
      <span className="queue-name">
        {conn}
        {expiring && <span className="queue-flag">expires {config.expirationMin / 60} h</span>}
      </span>
      <span className="queue-count">
        Queued {fmtCount(n)} ({fmtBytes(bytes)})
      </span>
      <span className="queue-bars">
        {bars.map((b) => (
          <span key={b.label} className={`queue-bar is-${fillLevel(b.pct)}`}>
            <span className="queue-bar-track" aria-hidden="true">
              <span className="queue-bar-fill" style={{ width: `${Math.min(100, b.pct)}%` }} />
            </span>
            <span className="queue-bar-text">
              {b.label} {b.pct}%
            </span>
          </span>
        ))}
      </span>
    </div>
  )
}

export function LaterInteraction({ id }: { id: 'B' | 'C' }) {
  return (
    <p className="later">
      <Draft />
      {PLACEHOLDER[id]}
    </p>
  )
}

/** Scrolls its table in its own frame on a phone. The frame is focusable so it can be scrolled by keyboard. */
export function TableFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must be focusable (WCAG 2.1.1)
    <section className="extra table-frame" aria-label={label} tabIndex={0}>
      {children}
    </section>
  )
}

/** A draft table of the page's content, in a TableFrame. */
function DataTable({
  label,
  head,
  rows,
  rowHeaders = true,
}: {
  label: string
  head: string[]
  rows: string[][]
  rowHeaders?: boolean
}) {
  return (
    <TableFrame label={label}>
      <Draft />
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first + rest.join()}>
              {rowHeaders ? <th scope="row">{first}</th> : <td>{first}</td>}
              {rest.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </TableFrame>
  )
}

export function SectionExtra({ section, sectionHref }: { section: Section; sectionHref: (id: string) => string }) {
  switch (section.extra) {
    case 'architecture':
      return (
        <aside className="extra extra-architecture">
          <h3>Lakehouse, common model, data mesh</h3>
          <p>
            <Draft />
            {ARCHITECTURE_NOTE} <a href={sectionHref(ARCHITECTURE_LINK.id)}>{ARCHITECTURE_LINK.text}</a>
          </p>
        </aside>
      )
    case 'provenance':
      return (
        <DataTable
          label="Provenance events for one LIMS result"
          head={PROVENANCE_COLS}
          rows={PROVENANCE_ROWS}
          rowHeaders={false}
        />
      )
    case 'comparison':
      return <DataTable label="Tool comparison" head={['', ...COMPARISON_COLS]} rows={COMPARISON_ROWS} />
    case 'nifi2':
      return <DataTable label="NiFi 1.x and 2.x" head={['', '1.x', '2.x']} rows={NIFI2_ROWS} />
    case 'versioning':
      return (
        <DataTable
          label="What goes into Git"
          head={['Goes into Git', 'Stays in the instance']}
          rows={VERSIONING_ROWS}
          rowHeaders={false}
        />
      )
    case 'pitfalls':
      return (
        <div className="extra">
          <Draft />
          <dl className="pitfalls">
            {PITFALLS.map(([wrong, right]) => (
              <div key={wrong}>
                <dt>
                  <span className="pitfall-mark" aria-hidden="true">
                    ✗{' '}
                  </span>
                  <span className="visually-hidden">Mistake: </span>
                  {wrong}
                </dt>
                <dd>{right}</dd>
              </div>
            ))}
          </dl>
        </div>
      )
    default:
      return null
  }
}
