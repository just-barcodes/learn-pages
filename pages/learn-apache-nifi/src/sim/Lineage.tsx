import { useState } from 'react'
import { ActionButton } from '../ui/ActionButton'
import { TableFrame } from '../ui/TableFrame'
import { ToggleGroup } from '../ui/ToggleGroup'
import { fmtBytes } from './format'
import {
  AGES,
  availability,
  INSTANCE_LABEL,
  LAST_STEP,
  lineageStatus,
  replayResult,
  RETENTION,
  shortUuid,
  stateAfter,
  type Age,
  type Instance,
  type ProvEvent,
  type Retention,
} from './follow'
import { KAFKA_HEADERS_TEXT, UUID } from './followSteps'

const NAME: Record<string, string> = Object.fromEntries(Object.entries(UUID).map(([k, v]) => [v, k]))

/** FlowFiles per instance, in lane order. */
const LANES: Record<Instance, string[]> = {
  'site-14': [UUID.A, UUID.B, UUID.C],
  central: [UUID.D, UUID.E, UUID.F],
}

function relation(e: ProvEvent) {
  if (e.children) return `→ ${e.children.map((c) => NAME[c] ?? c).join(', ')}`
  if (e.parents) return `← ${e.parents.map((c) => NAME[c] ?? c).join(', ')}`
  return null
}

/** Row index of each event, and the rows over which each FlowFile is alive (from its first appearance). */
function laneLayout(events: ProvEvent[], instance: Instance) {
  const rows = events.filter((e) => e.instance === instance)
  const span: Record<string, [number, number]> = {}
  rows.forEach((e, i) => {
    for (const ff of [e.flowfile, ...(e.children ?? []), ...(e.parents ?? [])]) {
      if (!LANES[instance].includes(ff)) continue
      const [a, b] = span[ff] ?? [i, i]
      span[ff] = [Math.min(a, i), Math.max(b, i)]
    }
  })
  return { rows, span }
}

function Graph({
  events,
  instance,
  selected,
  onSelect,
}: {
  events: ProvEvent[]
  instance: Instance
  selected: number | null
  onSelect: (id: number) => void
}) {
  const { rows, span } = laneLayout(events, instance)
  const laneIds = LANES[instance]
  return (
    <div className="lineage-graph" style={{ gridTemplateColumns: `repeat(${laneIds.length}, minmax(9.5rem, 1fr))` }}>
      {laneIds.map((ff, col) => (
        <span key={ff} className="lane-head" style={{ gridColumn: col + 1, gridRow: 1 }}>
          FlowFile {NAME[ff]} <code>{shortUuid(ff)}</code>
        </span>
      ))}
      {laneIds.map((ff, col) =>
        span[ff] ? (
          <span
            key={`line-${ff}`}
            className="lane-line"
            aria-hidden="true"
            style={{ gridColumn: col + 1, gridRow: `${span[ff][0] + 2} / ${span[ff][1] + 3}` }}
          />
        ) : null,
      )}
      {rows.map((e, i) => (
        <button
          key={e.id}
          type="button"
          className="evt-node"
          aria-pressed={selected === e.id}
          style={{ gridColumn: laneIds.indexOf(e.flowfile) + 1, gridRow: i + 2 }}
          onClick={() => onSelect(e.id)}
        >
          <span className="evt">{e.type}</span>
          {relation(e) && <span className="evt-rel">{relation(e)}</span>}
          <span className="evt-comp">{e.component}</span>
        </button>
      ))}
    </div>
  )
}

function Detail({ event, age, retention }: { event: ProvEvent; age: Age; retention: Retention }) {
  const [replayed, setReplayed] = useState(false)
  const a = availability(event, age, retention)
  return (
    <div className="evt-detail">
      <h4>
        Event {event.id}: <span className="evt">{event.type}</span> by {event.component}
      </h4>
      <dl className="attrs">
        <div>
          <dt>Time</dt>
          <dd>{event.time}</dd>
        </div>
        <div>
          <dt>FlowFile</dt>
          <dd>
            {NAME[event.flowfile]} · {event.flowfile}
          </dd>
        </div>
        <div>
          <dt>Content</dt>
          <dd>{event.claim ? `${event.claim}, ${fmtBytes(event.size)}` : 'none'}</dd>
        </div>
        {event.details && (
          <div>
            <dt>Details</dt>
            <dd>{event.details}</dd>
          </div>
        )}
        {Object.entries(event.attributes).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="replay">
        <ActionButton enabled={a.replay} describedBy={`replay-why-${event.id}`} onClick={() => setReplayed(true)}>
          Replay
        </ActionButton>
        <p id={`replay-why-${event.id}`}>{a.replay ? a.reason : `Replay is not possible. ${a.reason}`}</p>
      </div>
      <div aria-live="polite">
        {replayed && a.replay && <p className="replayed">{replayResult(event, NAME[event.flowfile])}</p>}
      </div>
    </div>
  )
}

/** The lineage of the file from "Follow one result", with the retention that decides what an auditor can still see. */
export function Lineage() {
  const events = stateAfter(LAST_STEP).events
  const [retention, setRetention] = useState<Retention>('default')
  const [age, setAge] = useState<Age>(0)
  const [selected, setSelected] = useState<number | null>(
    () => events.find((e) => e.component === 'Send raw')?.id ?? null,
  )
  const event = events.find((e) => e.id === selected) ?? null
  const first = availability(events[0], age, retention)
  const status = lineageStatus(events[0], event, age, retention)
  return (
    <section className="sim lineage" aria-labelledby="lin-title">
      <h3 id="lin-title">Lineage of QC_RESULTS_B2412-07.csv</h3>
      <div className="lineage-controls">
        <ToggleGroup
          legend="Retention"
          options={(Object.keys(RETENTION) as Retention[]).map((r) => ({ value: r, label: RETENTION[r].label }))}
          value={retention}
          onChange={setRetention}
        />
        <ToggleGroup
          legend="Days since the file was received"
          options={AGES.map((d) => ({ value: d, label: d === 0 ? 'Today' : `${d} days` }))}
          value={age}
          onChange={setAge}
        />
      </div>
      <p className="visually-hidden" aria-live="polite">
        {status}
      </p>
      {first.lineage ? (
        <>
          <p className="lineage-note">
            Two graphs, because each NiFi keeps its own provenance. Nothing links FlowFile B’s SEND to FlowFile D’s
            RECEIVE except the attributes the Kafka headers carried: {KAFKA_HEADERS_TEXT}. Select an event to see its
            attribute snapshot.
          </p>
          {(['site-14', 'central'] as const).map((inst) => (
            <section key={inst} className="lineage-instance" aria-label={`Lineage on ${inst}`}>
              <h4>{INSTANCE_LABEL[inst]}</h4>
              <TableFrame label={`Lineage graph, ${inst}`}>
                <Graph events={events} instance={inst} selected={selected} onSelect={setSelected} />
              </TableFrame>
            </section>
          ))}
          {event && <Detail key={`${event.id}-${age}-${retention}`} event={event} age={age} retention={retention} />}
        </>
      ) : (
        <p className="lineage-gone">{status}</p>
      )}
    </section>
  )
}
