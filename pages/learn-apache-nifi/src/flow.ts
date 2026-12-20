// Rough model of site 14's collector flow for the "Link down" interaction (mockup).
// ListFile -> FetchFile -> CryptographicHashContent -> JoltTransformRecord -> PublishKafka (to the centre).
// Time moves in 30-minute steps. Each step runs the processors from the last to the first, so a
// FlowFile moves one hop per step and every queue holds about one step of data on a normal day.

export type Link = 'up' | 'slow' | 'down'
export type Kind = 'lims' | 'mes' | 'hist'
export type Prioritizer = 'none' | 'priority'

export const STEP_MIN = 30
/** Model time a FlowFile needs from ListFile to mapped on a normal day: one hop per step. */
const TRANSIT_MIN = 3 * STEP_MIN
export const KB = 1024
export const MB = 1024 * KB
export const GB = 1024 * MB

export const KINDS: Record<Kind, { label: string; sample: string; bytes: number; perStep: number; priority: number }> =
  {
    lims: {
      label: 'LIMS quality results',
      sample: 'QC_RESULTS_B2412-07.csv',
      bytes: 48 * KB,
      perStep: 700,
      priority: 1,
    },
    mes: { label: 'MES batch records', sample: 'BR_B2412-07.xml', bytes: 350 * KB, perStep: 60, priority: 2 },
    hist: {
      label: 'Historian exports',
      sample: 'HIST_LINE3_20261220T0930.csv',
      bytes: 150 * MB,
      perStep: 2,
      priority: 3,
    },
  }

const KIND_ORDER: Kind[] = ['lims', 'mes', 'hist']

/** Files of one kind with the same enteredAt: listed at the same time, or still in the export folder. */
export interface Batch {
  kind: Kind
  count: number
  bytesEach: number
  /** Minutes since the start of the run when ListFile listed the files; NOT_LISTED while they sit in the folder. */
  enteredAt: number
}

/** enteredAt of files still in the export folder: no FlowFile exists for them yet. */
const NOT_LISTED = -1

export const CONNECTIONS = ['listed', 'fetched', 'hashed', 'mapped'] as const
export type ConnId = (typeof CONNECTIONS)[number]

export const PROCESSORS = [
  { id: 'list', name: 'ListFile', type: 'ListFile', input: null, output: 'listed' },
  { id: 'fetch', name: 'FetchFile', type: 'FetchFile', input: 'listed', output: 'fetched' },
  { id: 'hash', name: 'Hash content', type: 'CryptographicHashContent', input: 'fetched', output: 'hashed' },
  { id: 'map', name: 'Map to common model', type: 'JoltTransformRecord', input: 'hashed', output: 'mapped' },
  { id: 'publish', name: 'Send to centre', type: 'PublishKafka', input: 'mapped', output: null },
] as const satisfies readonly { id: string; name: string; type: string; input: ConnId | null; output: ConnId | null }[]

export type ProcessorId = (typeof PROCESSORS)[number]['id']

export interface Config {
  link: Link
  countThreshold: number
  sizeThreshold: number
  /** FlowFile expiration on the send connection (`mapped`), in minutes; 0 means off. */
  expirationMin: number
  prioritizer: Prioritizer
}

export const DEFAULT_CONFIG: Config = {
  link: 'up',
  countThreshold: 10_000,
  sizeThreshold: GB,
  expirationMin: 0,
  prioritizer: 'none',
}

export interface Tally {
  count: number
  bytes: number
}

export interface State {
  t: number
  /** Files in the export folder that ListFile has not listed yet. */
  unlisted: Batch[]
  queues: Record<ConnId, Batch[]>
  sent: Tally
  expired: Record<Kind, number>
  /** What each processor moved in the last step. */
  moved: Record<ProcessorId, Tally>
  arrived: number
}

/** Per-step processing capacity, in FlowFiles and bytes. Fixed, which is a simplification. */
const CAPACITY = { items: 6000, bytes: 8 * GB }
const PUBLISH: Record<Link, { items: number; bytes: number }> = {
  up: { items: 6000, bytes: 4 * GB },
  slow: { items: 600, bytes: 250 * MB },
  down: { items: 0, bytes: 0 },
}

const zero = (): Tally => ({ count: 0, bytes: 0 })

export function emptyState(): State {
  return {
    t: 0,
    unlisted: [],
    queues: { listed: [], fetched: [], hashed: [], mapped: [] },
    sent: zero(),
    expired: { lims: 0, mes: 0, hist: 0 },
    moved: { list: zero(), fetch: zero(), hash: zero(), map: zero(), publish: zero() },
    arrived: 0,
  }
}

export function count(batches: Batch[]): number {
  return batches.reduce((n, b) => n + b.count, 0)
}

/** Listed FlowFiles have no content yet: FetchFile reads it from the export folder. */
const holdsContent = (conn: ConnId) => conn !== 'listed'

/** Bytes queued in a connection. Listed FlowFiles have no content yet: the bytes are still in the export folder. */
export function queuedBytes(conn: ConnId, batches: Batch[]): number {
  if (!holdsContent(conn)) return 0
  return batches.reduce((n, b) => n + b.count * b.bytesEach, 0)
}

export function isFull(conn: ConnId, batches: Batch[], config: Config): boolean {
  return count(batches) >= config.countThreshold || queuedBytes(conn, batches) >= config.sizeThreshold
}

/** The connection that FlowFile expiration and the prioritizer apply to in this model. */
export const SEND_CONN: ConnId = 'mapped'

export function expires(conn: ConnId, config: Config): boolean {
  return conn === SEND_CONN && config.expirationMin > 0
}

/** Appends a batch, merging it into the last one when they match. Returns a new array. */
function push(into: Batch[], batch: Batch): Batch[] {
  const last = into.at(-1)
  if (last && last.kind === batch.kind && last.bytesEach === batch.bytesEach && last.enteredAt === batch.enteredAt) {
    return [...into.slice(0, -1), { ...last, count: last.count + batch.count }]
  }
  return [...into, { ...batch }]
}

/** Where a processor puts its output; null for the send that leaves the site. */
type Dest = { queue: Batch[]; conn: ConnId } | null

/**
 * Moves FlowFiles in queue order while the destination is below both thresholds and capacity is left.
 * A per-FlowFile processor checks back pressure before each FlowFile, so it never passes the object
 * threshold and passes the size threshold by less than one FlowFile. `wholeRun` models ListFile: it
 * checks once and then emits its whole listing. A FlowFile that starts while any byte budget is left
 * finishes in the same step. Returns the new source and destination queues; the inputs are not changed.
 */
function move(
  from: Batch[],
  dest: Dest,
  cap: { items: number; bytes: number },
  config: Config,
  { order = (b: Batch[]) => b, wholeRun = false } = {},
): { from: Batch[]; to: Batch[]; tally: Tally } {
  const remaining = order(from.map((b) => ({ ...b })))
  let to = dest ? dest.queue : []
  const tally = zero()
  let items = cap.items
  let bytes = cap.bytes
  if (dest && wholeRun && isFull(dest.conn, to, config)) return { from: remaining, to, tally }
  for (const batch of remaining) {
    while (batch.count > 0 && items > 0 && bytes > 0) {
      if (dest && !wholeRun && isFull(dest.conn, to, config)) break
      let k = Math.max(1, Math.min(batch.count, items, Math.floor(bytes / batch.bytesEach)))
      if (dest && !wholeRun) {
        const countRoom = config.countThreshold - count(to)
        const byteRoom = Math.ceil((config.sizeThreshold - queuedBytes(dest.conn, to)) / batch.bytesEach)
        k = Math.max(1, Math.min(k, countRoom, byteRoom))
      }
      if (dest) to = push(to, { ...batch, count: k })
      batch.count -= k
      items -= k
      bytes -= k * batch.bytesEach
      tally.count += k
      tally.bytes += k * batch.bytesEach
    }
    // Queue order holds: a batch that cannot move blocks the ones behind it.
    if (batch.count > 0) break
  }
  return { from: remaining.filter((b) => b.count > 0), to, tally }
}

function byPriority(batches: Batch[]): Batch[] {
  return [...batches].sort((a, b) => KINDS[a.kind].priority - KINDS[b.kind].priority || a.enteredAt - b.enteredAt)
}

export interface Arrival {
  kind: Kind
  count: number
  bytesEach: number
}

export function normalArrivals(): Arrival[] {
  return KIND_ORDER.map((kind) => ({ kind, count: KINDS[kind].perStep, bytesEach: KINDS[kind].bytes }))
}

/** One 30-minute step. Returns a new state; the input is not changed. */
export function step(prev: State, config: Config, arrivals: Arrival[] = normalArrivals()): State {
  const s: State = structuredClone(prev)
  const end = s.t + STEP_MIN

  // FlowFile expiration on the send connection: age counts from when the FlowFile entered NiFi.
  // The model's three hops to mapped stand in for seconds of processing, so they do not count.
  if (expires(SEND_CONN, config)) {
    const isExpired = (b: Batch) => end - b.enteredAt - TRANSIT_MIN > config.expirationMin
    for (const b of s.queues[SEND_CONN].filter(isExpired)) s.expired[b.kind] += b.count
    s.queues[SEND_CONN] = s.queues[SEND_CONN].filter((b) => !isExpired(b))
  }

  // PublishKafka: when the link is down every send fails. The model assumes failure is retried with yield,
  // so the FlowFiles stay queued in mapped.
  const pub = move(s.queues[SEND_CONN], null, PUBLISH[config.link], config, {
    order: config.prioritizer === 'priority' ? byPriority : undefined,
  })
  s.queues[SEND_CONN] = pub.from
  s.moved.publish = pub.tally
  s.sent.count += pub.tally.count
  s.sent.bytes += pub.tally.bytes

  // The processors between ListFile and PublishKafka, last first.
  for (const p of [...PROCESSORS].reverse()) {
    if (!p.input || !p.output) continue
    const r = move(s.queues[p.input], { queue: s.queues[p.output], conn: p.output }, CAPACITY, config)
    s.queues[p.input] = r.from
    s.queues[p.output] = r.to
    s.moved[p.id] = r.tally
  }

  // ListFile lists everything new in the folder, unless its outgoing connection is already full.
  const listed = move(
    s.unlisted,
    { queue: s.queues.listed, conn: 'listed' },
    { items: Infinity, bytes: Infinity },
    config,
    {
      wholeRun: true,
    },
  )
  // Listing creates the FlowFile: from here on its age counts.
  s.queues.listed = listed.to.map((b) => (b.enteredAt === NOT_LISTED ? { ...b, enteredAt: s.t } : b))
  s.unlisted = listed.from
  s.moved.list = { count: listed.tally.count, bytes: 0 }

  // New files land in the export folder; ListFile sees them at its next run.
  // ListFile lists the whole folder at once, so files of one kind and size can share one batch.
  for (const a of arrivals) {
    if (a.count === 0) continue
    const same = s.unlisted.find((b) => b.kind === a.kind && b.bytesEach === a.bytesEach)
    if (same) same.count += a.count
    else s.unlisted.push({ ...a, enteredAt: NOT_LISTED })
    s.arrived += a.count
  }
  s.t = end
  return s
}

/** Queued data is on disk in the FlowFile and content repositories, so a restart keeps it. */
export function restart(prev: State): State {
  const s = structuredClone(prev)
  s.moved = emptyState().moved
  return s
}

export type PresetId = 'normal' | 'down6h' | 'bigExport' | 'expire1h'

export interface Preset {
  id: PresetId
  label: string
  config: Config
  /** Steps of a normal day before the preset's situation starts. */
  warmup: number
  /** Steps run in the preset's situation. */
  steps: number
  extra?: Arrival[]
}

export const PRESETS: Preset[] = [
  { id: 'normal', label: 'Normal day', config: DEFAULT_CONFIG, warmup: 6, steps: 0 },
  { id: 'down6h', label: 'Link down six hours', config: { ...DEFAULT_CONFIG, link: 'down' }, warmup: 6, steps: 12 },
  {
    id: 'bigExport',
    label: 'One 2 GB historian export',
    config: DEFAULT_CONFIG,
    warmup: 6,
    steps: 6,
    extra: [{ kind: 'hist', count: 1, bytesEach: 2 * GB }],
  },
  {
    id: 'expire1h',
    label: 'Expiration one hour',
    config: { ...DEFAULT_CONFIG, link: 'down', expirationMin: 60 },
    warmup: 6,
    steps: 12,
  },
]

export function presetById(id: PresetId): Preset {
  return PRESETS.find((p) => p.id === id)!
}

/** A state and the settings shown with it, so stepping back restores both. */
export interface Entry {
  state: State
  config: Config
}

/** The states a preset passes through, so the reader can step back from where it ends. */
export function runPreset(preset: Preset): Entry[] {
  const history: Entry[] = [{ state: emptyState(), config: DEFAULT_CONFIG }]
  const last = () => history[history.length - 1].state
  for (let i = 0; i < preset.warmup; i++) history.push({ state: step(last(), DEFAULT_CONFIG), config: DEFAULT_CONFIG })
  for (let i = 0; i < preset.steps; i++) {
    const arrivals = i === 0 && preset.extra ? [...normalArrivals(), ...preset.extra] : normalArrivals()
    history.push({ state: step(last(), preset.config, arrivals), config: preset.config })
  }
  return history
}

export interface ProcessorStatus {
  id: ProcessorId
  scheduled: boolean
  note: string
}

export function processorStatus(s: State, config: Config): ProcessorStatus[] {
  return PROCESSORS.map((p) => {
    if (p.output && isFull(p.output, s.queues[p.output], config)) {
      return { id: p.id, scheduled: false, note: `not scheduled: back pressure on ${p.output}` }
    }
    if (p.id === 'publish' && config.link === 'down') {
      return { id: p.id, scheduled: true, note: 'running, every send fails: link down, FlowFiles stay queued' }
    }
    if (p.id === 'publish' && config.link === 'slow') return { id: p.id, scheduled: true, note: 'running, link slow' }
    return { id: p.id, scheduled: true, note: 'running' }
  })
}

export interface Summary {
  /** Files in the export folder that ListFile has not listed yet. */
  notListed: number
  /** Listed FlowFiles whose content is still in the export folder. */
  listedOnly: number
  onSiteDisk: Tally
  sent: number
  expired: number
  arrived: number
  /** Processors held back by back pressure. They keep their Running status; NiFi just does not trigger them. */
  notScheduled: ProcessorId[]
}

export function summarize(s: State, config: Config): Summary {
  const onSite = (['fetched', 'hashed', 'mapped'] as const).reduce(
    (t, c) => ({ count: t.count + count(s.queues[c]), bytes: t.bytes + queuedBytes(c, s.queues[c]) }),
    zero(),
  )
  return {
    notListed: count(s.unlisted),
    listedOnly: count(s.queues.listed),
    onSiteDisk: onSite,
    sent: s.sent.count,
    expired: s.expired.lims + s.expired.mes + s.expired.hist,
    arrived: s.arrived,
    notScheduled: processorStatus(s, config)
      .filter((p) => !p.scheduled)
      .map((p) => p.id),
  }
}

const ARRIVALS_PER_STEP = normalArrivals().reduce((n, a) => n + a.count, 0)

/** A few sentences on what happened and why, for the verdict panel. */
export function verdict(s: State, config: Config): string {
  const sum = summarize(s, config)
  const parts: string[] = []
  const backlog = count(s.queues.mapped) > ARRIVALS_PER_STEP
  if (sum.notScheduled.length > 0) {
    const names = sum.notScheduled.map((id) => PROCESSORS.find((p) => p.id === id)!.type)
    parts.push(
      `Back pressure: ${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} not scheduled because the next queue is full. Back pressure drops nothing; the data waits.`,
    )
  } else if (config.link === 'down' && expires(SEND_CONN, config)) {
    parts.push(
      'The send fails, so FlowFiles wait in mapped until expiration deletes them; that keeps mapped below its thresholds.',
    )
  } else if (config.link === 'down') {
    parts.push('The send fails, so FlowFiles collect in mapped; no queue has reached a threshold yet.')
  } else if (backlog && config.link === 'slow') {
    parts.push('The slow link sends less than arrives, so FlowFiles collect in mapped.')
  } else if (backlog) {
    parts.push('mapped holds more than one step of data; the link is up, so it drains.')
  } else {
    parts.push('No queue is at a threshold, so every processor is scheduled and data moves one hop per step.')
  }
  parts.push(
    `${fmtCount(sum.notListed + sum.listedOnly)} files still have their content in the export folder; ${fmtCount(sum.onSiteDisk.count)} FlowFiles (${fmtBytes(sum.onSiteDisk.bytes)}) wait on the site NiFi's disk.`,
  )
  if (sum.expired > 0) {
    parts.push(
      `${fmtCount(sum.expired)} FlowFiles expired on mapped and were deleted (EXPIRE events). On GxP data that is lost data.`,
    )
  }
  return parts.join(' ')
}

export function fmtCount(n: number): string {
  return n.toLocaleString('en-US')
}

/** Binary units, as NiFi shows them. */
export function fmtBytes(n: number): string {
  if (n < KB) return `${n} bytes`
  const units: [number, string][] = [
    [GB, 'GB'],
    [MB, 'MB'],
    [KB, 'KB'],
  ]
  const [size, unit] = units.find(([u]) => n >= u)!
  const v = n / size
  return `${v >= 100 ? Math.round(v) : Number(v.toFixed(1))} ${unit}`
}

export function fmtTime(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${h} h ${String(m).padStart(2, '0')} min`
}

export const SIMPLIFIES = [
  'Fixed processing rates and file sizes; no thread pools, run schedules or swapping.',
  'Only the success relationships are drawn. PublishKafka is assumed to retry failure with yield, so its FlowFiles stay in mapped; retry limits are not modelled.',
  'NiFi checks back pressure before each processor run, so a queue can pass a threshold by one run’s output: less than one FlowFile’s size here, a whole listing for ListFile.',
  'The two thresholds apply to all four connections; expiration and the prioritizer only to mapped.',
  'The prioritizer orders by data kind, as if an UpdateAttribute earlier in the flow set priority 1 for LIMS, 2 for MES and 3 for historian.',
  'Restart keeps every queued FlowFile; in-flight sessions rolling back and restart time are not modelled.',
  'Time moves in 30-minute steps and a FlowFile moves one hop per step; expiration ignores that model delay.',
]
