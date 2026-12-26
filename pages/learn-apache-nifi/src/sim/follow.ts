// Model for "Follow one result": one LIMS export file through site 14's NiFi and the central cluster.
// Each step is one processor's committed session. The state after a step is folded from the steps
// before it, so stepping back is just showing an earlier index.
import { STEPS } from './followSteps'

export { STEPS }

export type Instance = 'site-14' | 'central'

export const INSTANCE_LABEL: Record<Instance, string> = { 'site-14': 'site-14 NiFi', central: 'central cluster' }

export const shortUuid = (uuid: string) => `${uuid.slice(0, 8)}…`

/**
 * Where a replay puts the FlowFile: a connection, the processor it feeds, and which branch to the lakehouse
 * the copy then runs (both before the clone).
 */
export interface ReplayTarget {
  connection: string
  feeds: string
  branch: 'raw' | 'mapped' | 'both'
}

const replayTargetText = (r: ReplayTarget) => `the connection “${r.connection}”, which feeds ${r.feeds}`

export type EventType =
  | 'CREATE'
  | 'FETCH'
  | 'ATTRIBUTES_MODIFIED'
  | 'CLONE'
  | 'FORK'
  | 'CONTENT_MODIFIED'
  | 'SEND'
  | 'DROP'
  | 'RECEIVE'
  | 'JOIN'

export interface Claim {
  id: string
  /** What the bytes are, in the reader's terms. */
  label: string
  bytes: number
  instance: Instance
}

export interface FlowFile {
  uuid: string
  /** Short name used on the page: A, B, C ... */
  name: string
  instance: Instance
  attributes: Record<string, string>
  claim: string | null
  /** The queue the FlowFile sits in, or null once it has left the flow. */
  queue: string | null
}

export interface ProvEvent {
  id: number
  time: string
  type: EventType
  flowfile: string
  instance: Instance
  component: string
  size: number
  /** For CLONE, FORK and JOIN: the FlowFiles on the other side. */
  parents?: string[]
  children?: string[]
  /** Attributes after the event: provenance stores a snapshot. */
  attributes: Record<string, string>
  claim: string | null
  /** The connection a replay would put the FlowFile into; null for a source processor, which has none. */
  replayInto: ReplayTarget | null
  details?: string
}

interface Change {
  /** New or changed FlowFiles (whole objects; omitted attributes are removed). */
  put?: FlowFile[]
  /** FlowFiles that leave the flow. */
  remove?: string[]
  claims?: Claim[]
  events: Omit<ProvEvent, 'id'>[]
}

export interface Step {
  instance: Instance
  component: string
  type: string
  /** What the session did, for the step text. */
  text: string
  /** What a kill -9 right after this commit would leave. */
  ifKilled: string
  change: Change
}

export interface FollowState {
  flowfiles: FlowFile[]
  claims: (Claim & { refs: string[]; archived: boolean })[]
  events: ProvEvent[]
  /** Attribute names that the last step added or changed, per FlowFile uuid. */
  changed: Record<string, string[]>
  /** FlowFiles the last step created. */
  added: string[]
}

/** The state after `n` steps (0 = before the file is listed). */
export function stateAfter(n: number): FollowState {
  let flowfiles: FlowFile[] = []
  let claims: Claim[] = []
  let events: ProvEvent[] = []
  let changed: Record<string, string[]> = {}
  let added: string[] = []
  for (const s of STEPS.slice(0, n)) {
    const before = new Map(flowfiles.map((f) => [f.uuid, f]))
    changed = {}
    added = (s.change.put ?? []).filter((f) => !before.has(f.uuid)).map((f) => f.uuid)
    for (const f of s.change.put ?? []) {
      const old = before.get(f.uuid)
      changed[f.uuid] = Object.keys(f.attributes).filter((k) => old?.attributes[k] !== f.attributes[k])
    }
    const put = new Map((s.change.put ?? []).map((f) => [f.uuid, f]))
    flowfiles = [
      ...flowfiles.filter((f) => !put.has(f.uuid) && !(s.change.remove ?? []).includes(f.uuid)),
      ...put.values(),
    ]
    claims = [...claims, ...(s.change.claims ?? [])]
    events = [...events, ...s.change.events.map((e, i) => ({ ...e, id: events.length + i + 1 }))]
  }
  return {
    flowfiles,
    claims: claims.map((c) => {
      const refs = flowfiles.filter((f) => f.claim === c.id).map((f) => f.name)
      return { ...c, refs, archived: refs.length === 0 }
    }),
    events,
    changed,
    added,
  }
}

export const LAST_STEP = STEPS.length

// Retention after the last step: how long provenance events and archived content are kept.
export type Retention = 'default' | 'raised'

export const RETENTION: Record<Retention, { label: string; provenanceDays: number; archiveDays: number }> = {
  default: { label: 'Defaults: provenance 24 hours, content archive 7 days', provenanceDays: 1, archiveDays: 7 },
  raised: { label: 'Raised: provenance 30 days, content archive 7 days', provenanceDays: 30, archiveDays: 7 },
}

export const AGES = [0, 2, 10, 45] as const
export type Age = (typeof AGES)[number]

export interface Availability {
  /** The events can still be found, so the lineage can be drawn. */
  lineage: boolean
  /** Replay needs the event and the archived content. */
  replay: boolean
  /** The archived bytes are still on disk (they may outlive the event). */
  contentKept: boolean
  reason: string
}

/**
 * What an auditor can still do with an event `days` after it happened. The size limits of both
 * stores (1 GB provenance, 50 % disk for the archive) are not modelled: on a busy NiFi they remove
 * data earlier than the time limits.
 */
export function availability(event: ProvEvent, days: number, retention: Retention): Availability {
  const r = RETENTION[retention]
  const contentKept = days <= r.archiveDays
  if (days > r.provenanceDays) {
    return {
      lineage: false,
      replay: false,
      contentKept,
      reason: `Provenance keeps events for ${r.provenanceDays === 1 ? '24 hours' : `${r.provenanceDays} days`}; this one aged off, so there is no lineage and nothing to replay from.`,
    }
  }
  if (event.claim === null) {
    return { lineage: true, replay: false, contentKept, reason: 'This event has no content to replay.' }
  }
  if ((event.parents?.length ?? 0) > 1) {
    return {
      lineage: true,
      replay: false,
      contentKept,
      reason:
        'NiFi does not replay an event made from more than one parent, such as this JOIN. Replay a parent’s event instead.',
    }
  }
  if (event.replayInto === null) {
    return {
      lineage: true,
      replay: false,
      contentKept,
      reason: 'A source processor has no incoming connection to replay into.',
    }
  }
  if (!contentKept) {
    return {
      lineage: true,
      replay: false,
      contentKept,
      reason: `The event is still there, but the content archive keeps bytes for ${r.archiveDays} days and these have aged off, so only the lineage remains.`,
    }
  }
  return {
    lineage: true,
    replay: true,
    contentKept,
    reason: `Replay puts a copy into ${replayTargetText(event.replayInto)}.`,
  }
}

/** What happened after a replay of `event`, for the text under the Replay button. */
export function replayResult(event: ProvEvent, name: string): string {
  const into = event.replayInto ? replayTargetText(event.replayInto) : 'its connection'
  return `NiFi recorded a REPLAY event and put a copy of FlowFile ${name}, as it was at this event, into ${into}, and the copy runs the rest of that path again. ${replayLakehouseEffect(event.replayInto?.branch ?? 'both')}`
}

export const RAW_REPLAY_EFFECT = 'A raw copy written again replaces the object under the same key.'
export const MAPPED_REPLAY_EFFECT =
  'Mapped results appended to the table again are removed by the lakehouse MERGE on site.id, batch.id and result id.'

/** What the replayed copy's second pass does at the lakehouse. */
function replayLakehouseEffect(branch: ReplayTarget['branch']): string {
  if (branch === 'raw') return RAW_REPLAY_EFFECT
  if (branch === 'mapped') return MAPPED_REPLAY_EFFECT
  return `${RAW_REPLAY_EFFECT} ${MAPPED_REPLAY_EFFECT}`
}

/**
 * What the lineage view says about the file: that its events aged off (and whether the bytes are still on
 * disk), or what the selected event allows.
 */
export function lineageStatus(
  first: ProvEvent,
  selected: ProvEvent | null,
  days: number,
  retention: Retention,
): string {
  const file = availability(first, days, retention)
  if (!file.lineage) {
    const bytes = file.contentKept
      ? 'The archived bytes are still on disk for a few more days, but without an event there is nothing to search, draw or replay.'
      : 'The archived bytes are gone as well.'
    return `No events. ${file.reason} ${bytes}`
  }
  if (!selected) return ''
  return `Event ${selected.id}, ${selected.type}. ${availability(selected, days, retention).reason}`
}
