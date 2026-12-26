// Model of site 14's collector flow for the "Link down" interaction.
// ListFile -> FetchFile -> CryptographicHashContent -> JoltTransformRecord -> PublishKafka (to the centre).
// Time moves in 30-minute steps. Each step runs the processors from the last to the first, so a
// FlowFile moves one hop per step and every queue holds about one step of data on a normal day.

import { GB, KB, MB } from './format'

export type Link = 'up' | 'slow' | 'down'
export type DataKind = 'lims' | 'mes' | 'hist'
export type Prioritizer = 'none' | 'priority'

export const STEP_MIN = 30
/** Model time a FlowFile needs from listed to mapped on a normal day: one hop per step. */
export const TRANSIT_MIN = 3 * STEP_MIN

export const KINDS: Record<
  DataKind,
  { label: string; sample: string; bytes: number; perStep: number; priority: number }
> = {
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

export const KIND_ORDER: DataKind[] = ['lims', 'mes', 'hist']

/**
 * FlowFiles (or files not yet listed) of one kind and size with the same enteredAt. The model moves
 * groups, not single FlowFiles, so a step with thousands of FlowFiles stays cheap.
 */
export interface FlowFileGroup {
  kind: DataKind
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
  objectThreshold: number
  sizeThreshold: number
  /** FlowFile expiration on the send connection (`mapped`), in minutes; 0 means off. */
  expirationMin: number
  prioritizer: Prioritizer
}

export const DEFAULT_CONFIG: Config = {
  link: 'up',
  objectThreshold: 10_000,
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
  unlisted: FlowFileGroup[]
  queues: Record<ConnId, FlowFileGroup[]>
  sent: Tally
  expired: Record<DataKind, number>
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

export function count(batches: FlowFileGroup[]): number {
  return batches.reduce((n, b) => n + b.count, 0)
}

/** Listed FlowFiles have no content yet: FetchFile reads it from the export folder. */
const holdsContent = (conn: ConnId) => conn !== 'listed'

/** Bytes queued in a connection. Listed FlowFiles have no content yet: the bytes are still in the export folder. */
export function queuedBytes(conn: ConnId, batches: FlowFileGroup[]): number {
  if (!holdsContent(conn)) return 0
  return batches.reduce((n, b) => n + b.count * b.bytesEach, 0)
}

export type BackPressureCause = 'objects' | 'size' | 'both'

/** Which back pressure threshold a connection has reached, or null when it is below both. */
export function backPressureCause(conn: ConnId, batches: FlowFileGroup[], config: Config): BackPressureCause | null {
  const objects = count(batches) >= config.objectThreshold
  const size = queuedBytes(conn, batches) >= config.sizeThreshold
  if (objects && size) return 'both'
  if (objects) return 'objects'
  if (size) return 'size'
  return null
}

export function isFull(conn: ConnId, batches: FlowFileGroup[], config: Config): boolean {
  return backPressureCause(conn, batches, config) !== null
}

/** The connection that FlowFile expiration and the prioritizer apply to in this model. */
export const SEND_CONN: ConnId = 'mapped'

export function expires(conn: ConnId, config: Config): boolean {
  return conn === SEND_CONN && config.expirationMin > 0
}

/** Appends a group, merging it into the last one when they match. Returns a new array. */
function appendGroup(into: FlowFileGroup[], batch: FlowFileGroup): FlowFileGroup[] {
  const last = into.at(-1)
  if (last && last.kind === batch.kind && last.bytesEach === batch.bytesEach && last.enteredAt === batch.enteredAt) {
    return [...into.slice(0, -1), { ...last, count: last.count + batch.count }]
  }
  return [...into, { ...batch }]
}

/** Where a processor puts its output; null for the send that leaves the site. */
type Dest = { queue: FlowFileGroup[]; conn: ConnId } | null

/**
 * Moves FlowFiles while the destination is below both thresholds and capacity is left. `order` picks
 * which FlowFiles go first (the prioritizer); the FlowFiles left behind keep their arrival order, so
 * switching the prioritizer off later restores first-in, first-out. A per-FlowFile processor checks
 * back pressure before each FlowFile, so it never passes the object threshold and passes the size
 * threshold by less than one FlowFile. `wholeRun` models ListFile: it checks once and then emits its
 * whole listing. A FlowFile that starts while any byte budget is left finishes in the same step.
 * Returns the new source and destination queues; the inputs are not changed.
 */
function move(
  from: FlowFileGroup[],
  dest: Dest,
  cap: { items: number; bytes: number },
  config: Config,
  { order = (b: FlowFileGroup[]) => b, wholeRun = false } = {},
): { from: FlowFileGroup[]; to: FlowFileGroup[]; tally: Tally } {
  const remaining = from.map((b) => ({ ...b }))
  let to = dest ? dest.queue : []
  const tally = zero()
  let items = cap.items
  let bytes = cap.bytes
  if (dest && wholeRun && isFull(dest.conn, to, config)) return { from: remaining, to, tally }
  for (const batch of order(remaining)) {
    while (batch.count > 0 && items > 0 && bytes > 0) {
      if (dest && !wholeRun && isFull(dest.conn, to, config)) break
      let k = Math.max(1, Math.min(batch.count, items, Math.floor(bytes / batch.bytesEach)))
      if (dest && !wholeRun) {
        const countRoom = config.objectThreshold - count(to)
        const byteRoom = Math.ceil((config.sizeThreshold - queuedBytes(dest.conn, to)) / batch.bytesEach)
        k = Math.max(1, Math.min(k, countRoom, byteRoom))
      }
      if (dest) to = appendGroup(to, { ...batch, count: k })
      batch.count -= k
      items -= k
      bytes -= k * batch.bytesEach
      tally.count += k
      tally.bytes += k * batch.bytesEach
    }
    // The selected order holds: a batch that cannot move blocks the ones behind it.
    if (batch.count > 0) break
  }
  return { from: remaining.filter((b) => b.count > 0), to, tally }
}

function byPriority(batches: FlowFileGroup[]): FlowFileGroup[] {
  return [...batches].sort((a, b) => KINDS[a.kind].priority - KINDS[b.kind].priority || a.enteredAt - b.enteredAt)
}

export interface Arrival {
  kind: DataKind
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
    const isExpired = (b: FlowFileGroup) => end - b.enteredAt - TRANSIT_MIN >= config.expirationMin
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
  // Listing creates the FlowFile: from here on its age counts. It is shown in listed at the end of this step.
  s.queues.listed = listed.to.map((b) => (b.enteredAt === NOT_LISTED ? { ...b, enteredAt: end } : b))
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
    // Ends with the export in fetched, so the reader can step it through the flow.
    steps: 3,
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

/** Why a processor is or is not doing work: held by back pressure, failing or slow sends, or running normally. */
export type ProcessorCondition = 'held' | 'sends-fail' | 'link-slow' | 'running'

export interface ProcessorStatus {
  id: ProcessorId
  scheduled: boolean
  condition: ProcessorCondition
  /** The full output connection that holds the processor back. */
  heldBy?: ConnId
}

export function processorStatus(s: State, config: Config): ProcessorStatus[] {
  return PROCESSORS.map((p) => {
    if (p.output && isFull(p.output, s.queues[p.output], config)) {
      return { id: p.id, scheduled: false, condition: 'held', heldBy: p.output }
    }
    if (p.id === 'publish' && config.link === 'down') return { id: p.id, scheduled: true, condition: 'sends-fail' }
    if (p.id === 'publish' && config.link === 'slow') return { id: p.id, scheduled: true, condition: 'link-slow' }
    return { id: p.id, scheduled: true, condition: 'running' }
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
