import { ActionButton } from '../ui/ActionButton'
import { Explanation } from '../ui/Explanation'
import { Simplifies } from '../ui/Simplifies'
import { ToggleGroup } from '../ui/ToggleGroup'
import { fmtBytes, fmtCount, fmtHours, fmtTime, GB, MB } from './format'
import {
  CONNECTIONS,
  count,
  expires,
  isFull,
  PRESETS,
  PROCESSORS,
  processorStatus,
  queuedBytes,
  STEP_MIN,
  TRANSIT_MIN,
  summarize,
  type Config,
  type ConnId,
  type FlowFileGroup,
  type Link,
  type Prioritizer,
  type ProcessorStatus,
} from './linkdown'
import { useLinkDown, type LinkDownModel as Sim } from './useLinkDown'

// Names set as code in the explanations: connections, processors, attributes, event types.
const CODE_NAMES = [...CONNECTIONS, ...PROCESSORS.map((p) => p.type), 'EXPIRE', 'site.id']

const SIMPLIFIES = [
  'Fixed processing rates and file sizes; no thread pools, run schedules, swapping of large queues to disk, or session batching. The model keeps each file’s size through mapping; mapping changes it in practice (the file followed in the FlowFile section shrinks from 48 KB to 31 KB), so mapped fills sooner than in practice. A mapped FlowFile holds many records, and PublishKafka with a Record Reader and Record Writer sends one message per record, so even a mapped historian export stays under the 1 MB message limit.',
  'Only the success relationships are drawn. PublishKafka is assumed to retry failure with yield, so its FlowFiles stay in mapped; retry limits are not modelled.',
  'NiFi checks back pressure before it triggers a processor, so a queue can pass a threshold by one run’s output: by less than one FlowFile’s size here, by a whole listing for ListFile.',
  'The two thresholds apply to all four connections; expiration and the prioritizer only to mapped.',
  'Without a prioritizer NiFi does not specify the order; the model sends in arrival order.',
  'The prioritizer orders by data kind, as if an UpdateAttribute earlier in the flow set priority 1 for LIMS, 2 for MES and 3 for historian.',
  'Restart keeps every queued FlowFile; sessions in progress rolling back and the time a restart takes are not modelled.',
  `Time moves in ${STEP_MIN}-minute steps and a FlowFile moves one hop per step. Expiration ignores the ${TRANSIT_MIN} minutes of model transit from listed to mapped and is checked at every step, where NiFi checks it when it takes FlowFiles from the queue.`,
]

/** The processor's status in words: the full text, and a few words for the compact phone model. */
// The switch covers every condition, which TypeScript checks; oxlint cannot see that.
// oxlint-disable-next-line typescript/consistent-return
function statusText(st: ProcessorStatus): { full: string; short: string } {
  switch (st.condition) {
    case 'held':
      return { full: `not scheduled: back pressure on ${st.heldBy}`, short: 'not scheduled' }
    case 'sends-fail':
      return { full: 'running, every send fails: link down, FlowFiles stay queued', short: 'sends fail' }
    case 'link-slow':
      return { full: 'running, link slow', short: 'link slow' }
    case 'running':
      return { full: 'running', short: 'running' }
  }
}

const LINKS: Link[] = ['up', 'slow', 'down']
const STEPS_PER_6H = (6 * 60) / STEP_MIN
const COUNTS = [1_000, 10_000, 50_000]
const SIZES = [100 * MB, GB, 10 * GB]
const EXPIRATIONS = [0, 60, 240]

/** NiFi's progress bar colours: green to 60 %, yellow to 85 %, red above. The percentage is always shown too. */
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
function QueueLabel({
  conn,
  batches,
  config,
  delta,
}: {
  conn: ConnId
  batches: FlowFileGroup[]
  config: Config
  delta?: number
}) {
  const n = count(batches)
  const bytes = queuedBytes(conn, batches)
  const bars = [
    { label: 'objects', pct: percent(n, config.objectThreshold) },
    { label: 'size', pct: percent(bytes, config.sizeThreshold) },
  ]
  const full = isFull(conn, batches, config)
  return (
    <div className={`queue${full ? ' is-full' : ''}`} data-conn={conn}>
      <span className="queue-name">
        <code>{conn}</code>
        {full && (
          <span className="queue-flag">
            full<span className="wide-only">: back pressure</span>
          </span>
        )}
        {expires(conn, config) && <span className="queue-flag">expires after {fmtHours(config.expirationMin)}</span>}
        {delta !== undefined && (
          <span className="queue-delta">
            {delta > 0 ? '+' : '−'}
            {fmtCount(Math.abs(delta))}
            <span className="visually-hidden"> FlowFiles in the last action</span>
          </span>
        )}
      </span>
      <span className="queue-count">
        <span className="wide-only">Queued </span>
        {fmtCount(n)} ({fmtBytes(bytes)})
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

function FlowModel({ sim }: { sim: Sim }) {
  const { state, config } = sim
  const status = processorStatus(state, config)
  const sum = summarize(state, config)
  return (
    <ol className="ld-flow" aria-label="site-14 collector flow">
      <li className="ld-end">
        <span className="end-name">export folders of LIMS, MES and historian</span>
        <span>
          {fmtCount(sum.notListed)} files arrived since ListFile last ran; content of {fmtCount(sum.listedOnly)} listed
          FlowFiles still here
        </span>
      </li>
      {PROCESSORS.map((p, i) => {
        const st = status[i]
        const moved = state.moved[p.id]
        return (
          <li key={p.id} className="ld-step">
            <div className={`proc${st.scheduled ? '' : ' is-held'}`} data-proc={p.id}>
              <span className="proc-type">{p.type}</span>
              <span className="proc-status">
                <span className="wide-only">{statusText(st).full}</span>
                <span className="phone-only">{statusText(st).short}</span>
              </span>
              <span className="proc-stats">
                {p.id === 'publish' ? 'Sent' : 'Out'} {fmtCount(moved.count)}
                {p.id !== 'list' && ` (${fmtBytes(moved.bytes)})`} · last {STEP_MIN} min
              </span>
            </div>
            {p.output && (
              <div className="conn">
                <span className="conn-rel">success</span>
                <QueueLabel
                  conn={p.output}
                  batches={state.queues[p.output]}
                  config={config}
                  delta={sim.changed[p.output]}
                />
              </div>
            )}
          </li>
        )
      })}
      <li className="ld-end">
        <span className="end-name">central Kafka, common-model topics</span>
        <span>
          {fmtCount(state.sent.count)} FlowFiles sent ({fmtBytes(state.sent.bytes)})
        </span>
        {sum.expired > 0 && (
          <span className="ld-expired">
            Deleted by expiration on <code>mapped</code>: {fmtCount(sum.expired)} FlowFiles (EXPIRE events)
          </span>
        )}
      </li>
    </ol>
  )
}

function Settings({ sim }: { sim: Sim }) {
  const { config, setConfig } = sim
  return (
    <div className="ld-setup">
      <ToggleGroup
        legend="Start from"
        options={PRESETS.map((p) => ({ value: p.id, label: p.label }))}
        value={sim.preset}
        onChange={sim.load}
      />
      <ToggleGroup
        legend="Link to the centre"
        options={LINKS.map((l) => ({ value: l, label: l, name: `Link ${l}` }))}
        value={config.link}
        onChange={(link) => setConfig({ link })}
      />
      <div className="ctl-fields">
        <label>
          <span>Back Pressure Object Threshold (all connections)</span>
          <select
            value={config.objectThreshold}
            onChange={(e) => setConfig({ objectThreshold: Number(e.target.value) })}
          >
            {COUNTS.map((n) => (
              <option key={n} value={n}>
                {fmtCount(n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Back Pressure Data Size Threshold (all connections)</span>
          <select value={config.sizeThreshold} onChange={(e) => setConfig({ sizeThreshold: Number(e.target.value) })}>
            {SIZES.map((n) => (
              <option key={n} value={n}>
                {fmtBytes(n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>
            FlowFile Expiration on <code>mapped</code>
          </span>
          <select value={config.expirationMin} onChange={(e) => setConfig({ expirationMin: Number(e.target.value) })}>
            {EXPIRATIONS.map((n) => (
              <option key={n} value={n}>
                {n === 0 ? '0 sec (off)' : fmtHours(n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>
            Prioritizer on <code>mapped</code>
          </span>
          <select
            value={config.prioritizer}
            onChange={(e) => setConfig({ prioritizer: e.target.value as Prioritizer })}
          >
            <option value="none">None (default)</option>
            <option value="priority">PriorityAttributePrioritizer (quality results first)</option>
          </select>
        </label>
      </div>
    </div>
  )
}

function TimeControls({ sim }: { sim: Sim }) {
  return (
    <fieldset className="ld-time">
      <legend>
        Time <strong>{fmtTime(sim.state.t)}</strong>
      </legend>
      <div className="ctl-buttons">
        <ActionButton enabled={sim.canUndo} onClick={sim.undo} describedBy={sim.canUndo ? undefined : 'ld-undo-why'}>
          Undo step
        </ActionButton>
        <button type="button" onClick={() => sim.forward(1)}>
          +{STEP_MIN} min
        </button>
        <button type="button" onClick={() => sim.forward(STEPS_PER_6H)}>
          +6 h
        </button>
        <button type="button" onClick={sim.restartNifi}>
          Restart NiFi
        </button>
      </div>
      {!sim.canUndo && (
        <p className="ctl-note" id="ld-undo-why">
          Undo is off: this is the earliest state kept.
        </p>
      )}
    </fieldset>
  )
}

/** Interaction A: site 14's collector while the link to the centre slows down or fails. */
export function LinkDown() {
  const sim = useLinkDown('normal')
  return (
    <section className="sim ld" aria-labelledby="ld-title">
      <h3 id="ld-title">Site 14’s collector</h3>
      <Settings sim={sim} />
      <div className="ld-board">
        <FlowModel sim={sim} />
        <div className="ld-side">
          <TimeControls sim={sim} />
          <Explanation id="ld-explain" lines={sim.explanation} codeNames={CODE_NAMES} />
          <Simplifies items={SIMPLIFIES} />
        </div>
      </div>
    </section>
  )
}
