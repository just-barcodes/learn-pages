import { useState } from 'react'
import { TableFrame } from '../ui/TableFrame'
import { fmtBytes } from './format'
import { ActionButton } from '../ui/ActionButton'
import { ToggleGroup } from '../ui/ToggleGroup'
import { INSTANCE_LABEL, LAST_STEP, shortUuid, stateAfter, STEPS, type FollowState } from './follow'

type Pane = 'flowfiles' | 'content' | 'events'
const PANES: { id: Pane; label: string }[] = [
  { id: 'flowfiles', label: 'FlowFiles' },
  { id: 'content', label: 'Content repository' },
  { id: 'events', label: 'Provenance events' },
]

function FlowFiles({ s }: { s: FollowState }) {
  if (s.flowfiles.length === 0) {
    return <p className="empty">No FlowFile for this file is in a queue.</p>
  }
  return (
    <>
      {s.flowfiles.map((f) => {
        const changed = s.changed[f.uuid] ?? []
        const isNew = s.added.includes(f.uuid)
        return (
          <div key={f.uuid} className="ff" data-flowfile={f.name}>
            <p className="ff-head">
              <strong>FlowFile {f.name}</strong>
              {isNew && <span className="mark">new</span>}
              <span className="ff-where">
                {INSTANCE_LABEL[f.instance]}, queue <code>{f.queue}</code>
              </span>
            </p>
            <dl className="attrs">
              <div>
                <dt>uuid</dt>
                <dd>{f.uuid}</dd>
              </div>
              {Object.entries(f.attributes).map(([k, v]) => (
                <div key={k} className={!isNew && changed.includes(k) ? 'is-changed' : undefined}>
                  <dt>{k}</dt>
                  <dd>
                    {v}
                    {!isNew && changed.includes(k) && <span className="mark">changed</span>}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="ff-claim">
              content: {f.claim ? <code className="claim-ref">{f.claim}</code> : 'none yet (0 bytes)'}
            </p>
          </div>
        )
      })}
    </>
  )
}

function Content({ s }: { s: FollowState }) {
  if (s.claims.length === 0) return <p className="empty">No bytes in a content repository yet.</p>
  return (
    <ul className="claims">
      {s.claims.map((c) => (
        <li key={c.id} className={`claim${c.archived ? ' is-archived' : ''}`} data-claim={c.id}>
          <span className="claim-id">
            <code>{c.id}</code> · {fmtBytes(c.bytes)} · {INSTANCE_LABEL[c.instance]}
          </span>
          <span>{c.label}</span>
          <span className="claim-refs">
            {c.archived
              ? 'archived: no FlowFile points to it; kept for provenance until the archive ages off'
              : `referenced by FlowFile ${c.refs.join(' and ')}`}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Events({ s }: { s: FollowState }) {
  if (s.events.length === 0) return <p className="empty">No provenance events yet.</p>
  return (
    <TableFrame label="Provenance events">
      <table className="prov">
        <thead>
          <tr>
            <th scope="col">Date/Time</th>
            <th scope="col">Type</th>
            <th scope="col">FlowFile UUID</th>
            <th scope="col">Size</th>
            <th scope="col">Component Name</th>
            <th scope="col">Instance</th>
          </tr>
        </thead>
        <tbody>
          {s.events.map((e) => (
            <tr key={e.id}>
              <td>{e.time}</td>
              <td>
                <span className="evt">{e.type}</span>
              </td>
              <td>
                <code>{shortUuid(e.flowfile)}</code>
              </td>
              <td className="num">{fmtBytes(e.size)}</td>
              <td>{e.component}</td>
              <td>{INSTANCE_LABEL[e.instance]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableFrame>
  )
}

/** Interaction B: one LIMS export file through site 14's flow and the central landing, then its lineage. */
export function FollowResult() {
  const [n, setN] = useState(1)
  const [pane, setPane] = useState<Pane>('flowfiles')
  const s = stateAfter(n)
  const st = STEPS[n - 1]
  return (
    <section className="sim fr" aria-labelledby="fr-title">
      <h3 id="fr-title">Follow QC_RESULTS_B2412-07.csv</h3>
      <div className="fr-step">
        <div className="fr-controls">
          <ActionButton enabled={n > 1} describedBy={n > 1 ? undefined : 'fr-at-first'} onClick={() => setN(n - 1)}>
            Previous step
          </ActionButton>
          <ActionButton
            enabled={n < LAST_STEP}
            describedBy={n < LAST_STEP ? undefined : 'fr-at-last'}
            onClick={() => setN(n + 1)}
          >
            Next step
          </ActionButton>
          <ActionButton enabled={n > 1} describedBy={n > 1 ? undefined : 'fr-at-first'} onClick={() => setN(1)}>
            First step
          </ActionButton>
          <ActionButton
            enabled={n < LAST_STEP}
            describedBy={n < LAST_STEP ? undefined : 'fr-at-last'}
            onClick={() => setN(LAST_STEP)}
          >
            Last step
          </ActionButton>
          <span className="fr-count">
            Step {n} of {LAST_STEP}
          </span>
          <span className="visually-hidden" id="fr-at-first">
            Off: this is already the first step.
          </span>
          <span className="visually-hidden" id="fr-at-last">
            Off: this is already the last step.
          </span>
        </div>
        <div aria-live="polite" className="fr-text">
          <p className="fr-proc">
            <span className="fr-instance">{INSTANCE_LABEL[st.instance]}</span> {st.component} <code>{st.type}</code>
          </p>
          <p>{st.text}</p>
          <p className="fr-kill">{st.ifKilled}</p>
        </div>
      </div>
      <div className="fr-tabs">
        <ToggleGroup
          legend="Show"
          options={PANES.map((p) => ({ value: p.id, label: p.label }))}
          value={pane}
          onChange={setPane}
        />
      </div>
      <div className="fr-panes">
        {PANES.map((p) => (
          <section
            key={p.id}
            id={`fr-pane-${p.id}`}
            className={`fr-pane fr-pane-${p.id}${pane === p.id ? ' is-selected' : ''}`}
            aria-labelledby={`fr-h-${p.id}`}
          >
            <h4 id={`fr-h-${p.id}`}>{p.label}</h4>
            {p.id === 'flowfiles' && <FlowFiles s={s} />}
            {p.id === 'content' && <Content s={s} />}
            {p.id === 'events' && <Events s={s} />}
          </section>
        ))}
      </div>
      <p className="fr-later">
        The lineage of these events, and what is left of it days later, is in{' '}
        <a href="#provenance">Provenance, lineage and data integrity</a>.
      </p>
    </section>
  )
}
