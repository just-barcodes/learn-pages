// Plain sentences for the "What just happened" panel of the Link down interaction. Each action gets
// the states it passed through, so the text can say what changed, in which order and why.
import { fmtBytes, fmtCount, fmtHours, fmtTime } from './format'
import {
  backPressureCause,
  CONNECTIONS,
  count,
  isFull,
  KIND_ORDER,
  PROCESSORS,
  processorStatus,
  queuedBytes,
  STEP_MIN,
  summarize,
  type Config,
  type ConnId,
  type DataKind,
  type Entry,
  type PresetId,
  type ProcessorId,
  type State,
} from './linkdown'

export type Action =
  | { kind: 'forward'; steps: number }
  | { kind: 'restart' }
  | { kind: 'undo' }
  | { kind: 'preset'; id: PresetId; warmup: number }
  | { kind: 'settings'; before: Config }

const procType = (id: ProcessorId) => PROCESSORS.find((p) => p.id === id)!.type

/** The processor whose output a connection is: back pressure on that connection stops it. */
const feeder = (conn: ConnId) => PROCESSORS.find((p) => p.output === conn)!

/** The threshold a full connection reached, in words. Only called for a connection that is full. */
function reachedThresholdText(conn: ConnId, s: State, config: Config): string {
  const cause = backPressureCause(conn, s.queues[conn], config)
  if (cause === 'both')
    return `both thresholds (${fmtCount(config.objectThreshold)} FlowFiles and ${fmtBytes(config.sizeThreshold)})`
  if (cause === 'objects') return `its object threshold of ${fmtCount(config.objectThreshold)} FlowFiles`
  return `its size threshold of ${fmtBytes(config.sizeThreshold)}`
}

/** "mapped grew from 1,462 to 2,924 FlowFiles (1.2 GB)" for each connection that changed. */
function queueChanges(from: State, to: State): string[] {
  const out: string[] = []
  for (const conn of CONNECTIONS) {
    const a = count(from.queues[conn])
    const b = count(to.queues[conn])
    if (a === b) continue
    const size = conn === 'listed' ? 'no content yet' : fmtBytes(queuedBytes(conn, to.queues[conn]))
    out.push(`${conn} ${b > a ? 'grew' : 'shrank'} from ${fmtCount(a)} to ${fmtCount(b)} FlowFiles (${size})`)
  }
  return out
}

/** Threshold crossings and scheduling changes along a path of states, in the order they happened. */
function crossings(path: Entry[]): string[] {
  const out: string[] = []
  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1]
    const cur = path[i]
    for (const conn of [...CONNECTIONS].reverse()) {
      const was = isFull(conn, prev.state.queues[conn], prev.config)
      const now = isFull(conn, cur.state.queues[conn], cur.config)
      if (was === now) continue
      const at = fmtTime(cur.state.t)
      const p = procType(feeder(conn).id)
      if (now) {
        const stop =
          conn === 'listed'
            ? `NiFi stopped scheduling ${p}, so new files stay in the export folders without a FlowFile`
            : `NiFi stopped scheduling ${p}, the processor that feeds it; it still shows Running but takes nothing from its input queue`
        out.push(`At ${at} ${conn} reached ${reachedThresholdText(conn, cur.state, cur.config)}, so ${stop}.`)
      } else {
        out.push(`At ${at} ${conn} fell below its thresholds, so ${p} is scheduled again.`)
      }
    }
  }
  return out
}

function sendSentence(path: Entry[]): string {
  const last = path[path.length - 1]
  const first = path[0]
  const sent = last.state.sent.count - first.state.sent.count
  const sentBytes = last.state.sent.bytes - first.state.sent.bytes
  const links = new Set(path.slice(1).map((e) => e.config.link))
  if (sent === 0 && links.has('down')) {
    return 'PublishKafka sent nothing: the link is down, every send fails, and with retry the FlowFiles stay in mapped.'
  }
  const slow = links.has('slow') ? ' over the slow link, less than arrives in the same time' : ''
  return `PublishKafka sent ${fmtCount(sent)} FlowFiles (${fmtBytes(sentBytes)}) to the centre${slow}.`
}

const KIND_WORD: Record<DataKind, string> = { lims: 'LIMS', mes: 'MES', hist: 'historian' }

function expirySentence(path: Entry[]): string | null {
  const first = path[0].state.expired
  const last = path[path.length - 1].state.expired
  const config = path[path.length - 1].config
  const kinds = KIND_ORDER.filter((k) => last[k] > first[k])
  const total = kinds.reduce((n, k) => n + last[k] - first[k], 0)
  if (total > 0) {
    const parts = kinds.map((k) => `${KIND_WORD[k]} ${fmtCount(last[k] - first[k])}`).join(', ')
    const mappedFull = path.some((e) => isFull('mapped', e.state.queues.mapped, e.config))
    const why = mappedFull
      ? ''
      : ' Because expiration keeps emptying mapped, it never reaches a threshold: back pressure never starts, nothing upstream stops, and new data keeps flowing in only to be deleted.'
    return `Expiration deleted ${fmtCount(total)} FlowFiles from mapped (${parts}): they had been in NiFi for at least ${fmtHours(config.expirationMin)}. Each one got an EXPIRE provenance event and its content is gone; for GxP records that is data loss.${why}`
  }
  if (config.expirationMin > 0) {
    return `Expiration is set on mapped, but no FlowFile there has reached ${fmtHours(config.expirationMin)} yet, so it deleted nothing.`
  }
  return null
}

/** Where the data waits now, naming only the places that hold something. */
export function whereItWaits(s: State, config: Config): string {
  const sum = summarize(s, config)
  const places: string[] = []
  if (sum.notListed > 0)
    places.push(`${fmtCount(sum.notListed)} files that arrived in the export folders since ListFile last ran`)
  if (sum.listedOnly > 0)
    places.push(`${fmtCount(sum.listedOnly)} FlowFiles in listed whose content is still in the export folders`)
  if (sum.onSiteDisk.count > 0)
    places.push(
      `${fmtCount(sum.onSiteDisk.count)} FlowFiles (${fmtBytes(sum.onSiteDisk.bytes)}) in the site NiFi’s repositories`,
    )
  if (places.length === 0) return 'Nothing waits: every file has been sent.'
  return `Data waits in ${places.length === 1 ? 'one place' : `${places.length} places`}: ${places.join('; ')}.`
}

/** Says why no queue changed size: either the same amount moved one hop, or nothing could move at all. */
function unchangedQueues(to: Entry): string {
  const movedAny = PROCESSORS.some((p) => p.id !== 'list' && to.state.moved[p.id].count > 0)
  if (movedAny) return 'No queue changed size: each step moves the same amount one hop further.'
  return 'No queue changed size: every queue is full and nothing moved. New files wait in the export folders without a FlowFile.'
}

function explainTimeStep(path: Entry[], steps: number): string[] {
  const from = path[0].state
  const to = path[path.length - 1].state
  const minutes = steps * STEP_MIN
  const lead =
    steps === 1
      ? `+${minutes} min: the clock moved from ${fmtTime(from.t)} to ${fmtTime(to.t)}.`
      : `+${minutes / 60} h: ${steps} steps of ${STEP_MIN} minutes, from ${fmtTime(from.t)} to ${fmtTime(to.t)}.`
  const out = [lead, sendSentence(path)]
  const changes = queueChanges(from, to)
  out.push(changes.length > 0 ? `${changes.join('; ')}.` : unchangedQueues(path[path.length - 1]))
  out.push(...crossings(path))
  const expiry = expirySentence(path)
  if (expiry) out.push(expiry)
  out.push(whereItWaits(to, path[path.length - 1].config))
  return out
}

const PRESET_LEAD: Record<PresetId, string> = {
  normal: 'Loaded a normal day: three hours with the link up.',
  down6h: 'Loaded three hours of a normal day, then six hours with the link to the centre down.',
  bigExport:
    'Loaded three hours of a normal day, then one 2 GB historian export landing in the folder, followed for 90 minutes.',
  expire1h:
    'Loaded three hours of a normal day, then six hours with the link down and FlowFile Expiration on mapped set to 1 hour.',
}

function explainSettings(before: Config, entry: Entry): string[] {
  const after = entry.config
  const changed: string[] = []
  if (before.link !== after.link) changed.push(`the link is now ${after.link}`)
  if (before.objectThreshold !== after.objectThreshold)
    changed.push(`the object threshold is now ${fmtCount(after.objectThreshold)} on every connection`)
  if (before.sizeThreshold !== after.sizeThreshold)
    changed.push(`the size threshold is now ${fmtBytes(after.sizeThreshold)} on every connection`)
  if (before.expirationMin !== after.expirationMin)
    changed.push(
      after.expirationMin === 0
        ? 'FlowFile Expiration on mapped is off'
        : `FlowFile Expiration on mapped is ${fmtHours(after.expirationMin)}`,
    )
  if (before.prioritizer !== after.prioritizer)
    changed.push(
      after.prioritizer === 'priority'
        ? 'mapped sends quality results first'
        : 'mapped has no prioritizer; NiFi then does not specify the order, and the model sends in arrival order',
    )
  const out = [`Settings changed: ${changed.join('; ')}. Data moves at the next step.`]
  const was = processorStatus(entry.state, before)
  const now = processorStatus(entry.state, after)
  for (let i = 0; i < now.length; i++) {
    const p = PROCESSORS[i]
    if (was[i].scheduled && !now[i].scheduled && p.output) {
      out.push(
        `${p.output} is already at or above ${reachedThresholdText(p.output, entry.state, after)}, so NiFi stops scheduling ${p.type} now.`,
      )
    } else if (!was[i].scheduled && now[i].scheduled && p.output) {
      out.push(`${p.output} is below the new thresholds, so ${p.type} is scheduled again.`)
    }
  }
  return out
}

/**
 * The sentences for one action. `before` is the history before the action, `after` the history
 * after it, both ending with the shown entry.
 */
// The switch covers every action kind, which TypeScript checks; oxlint cannot see that.
// oxlint-disable-next-line typescript/consistent-return
export function explain(action: Action, before: Entry[], after: Entry[]): string[] {
  const shown = after[after.length - 1]
  switch (action.kind) {
    case 'forward':
      return explainTimeStep(after.slice(after.length - 1 - action.steps), action.steps)
    case 'restart': {
      const queued = CONNECTIONS.reduce((n, c) => n + count(shown.state.queues[c]), 0)
      const bytes = CONNECTIONS.reduce((n, c) => n + queuedBytes(c, shown.state.queues[c]), 0)
      return [
        'NiFi restarted. On start it read the FlowFile repository (checkpoint plus write-ahead log) and put every FlowFile back in the queue its last committed session left it in.',
        `All ${fmtCount(queued)} queued FlowFiles came back, and their ${fmtBytes(bytes)} of content was never moved: it stays in the content repository. A session still running at the kill would roll back, and its FlowFiles would return to its input queue.`,
        whereItWaits(shown.state, shown.config),
      ]
    }
    case 'undo': {
      const prev = before[before.length - 1]
      const lead =
        prev.state.t === shown.state.t
          ? `Undid the restart: the clock stays at ${fmtTime(shown.state.t)}, with the settings shown then.`
          : `Undid one step: the clock is back at ${fmtTime(shown.state.t)} from ${fmtTime(prev.state.t)}, with the settings shown then.`
      return [lead, whereItWaits(shown.state, shown.config)]
    }
    case 'preset': {
      const situation = after.slice(action.warmup)
      const out = [PRESET_LEAD[action.id]]
      if (situation.length > 1) {
        out.push(sendSentence(situation))
        out.push(...crossings(situation))
        const expiry = expirySentence(situation)
        if (expiry) out.push(expiry)
      } else {
        out.push('Every queue holds about one step of arrivals and every processor is scheduled.')
      }
      out.push(whereItWaits(shown.state, shown.config))
      return out
    }
    case 'settings':
      return explainSettings(action.before, shown)
  }
}

/** Connections whose size the last action changed, for the change marks on the model. */
export function changedQueues(before: State, after: State): Partial<Record<ConnId, number>> {
  const out: Partial<Record<ConnId, number>> = {}
  for (const conn of CONNECTIONS) {
    const d = count(after.queues[conn]) - count(before.queues[conn])
    if (d !== 0) out[conn] = d
  }
  return out
}
