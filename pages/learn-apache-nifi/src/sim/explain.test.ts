import { describe, expect, it } from 'vitest'
import { changedQueues, explain, whereItWaits } from './explain'
import { fmtCount } from './format'
import {
  DEFAULT_CONFIG,
  presetById,
  restart,
  runPreset,
  step,
  CONNECTIONS,
  count,
  type Config,
  type Entry,
  type PresetId,
} from './linkdown'

const entries = (id: PresetId) => runPreset(presetById(id))

/** Steps `n` times from the end of a history with the given settings, like the +30 min button. */
function forward(history: Entry[], n: number, config: Config = history.at(-1)!.config): Entry[] {
  const out = [...history]
  for (let i = 0; i < n; i++) out.push({ state: step(out.at(-1)!.state, config), config })
  return out
}

const text = (lines: string[]) => lines.join(' ')

describe('forward', () => {
  it('says on a normal day that the send works and no queue grew', () => {
    const before = entries('normal')
    const after = forward(before, 1)
    const t = text(explain({ kind: 'forward', steps: 1 }, before, after))
    expect(t).toContain('+30 min: the clock moved from 3 h 00 min to 3 h 30 min.')
    expect(t).toContain(`PublishKafka sent ${fmtCount(after.at(-1)!.state.moved.publish.count)} FlowFiles`)
    expect(t).toContain('No queue changed size')
    expect(t).not.toContain('stopped scheduling')
  })

  it('says a slow link sends less than arrives', () => {
    const before = entries('normal')
    const after = forward(before, 1, { ...DEFAULT_CONFIG, link: 'slow' })
    expect(text(explain({ kind: 'forward', steps: 1 }, before, after))).toContain(
      'over the slow link, less than arrives in the same time',
    )
    expect(after.at(-1)!.state.moved.publish.count).toBeLessThan(after.at(-1)!.state.moved.list.count)
  })

  it('says when every queue is full and nothing moves', () => {
    const before = forward(entries('down6h'), 40)
    const after = forward(before, 1)
    expect(text(explain({ kind: 'forward', steps: 1 }, before, after))).toContain(
      'every queue is full and nothing moved',
    )
  })

  it('names the queue that grew when the link goes down', () => {
    const before = entries('normal')
    const config = { ...DEFAULT_CONFIG, link: 'down' as const }
    const after = forward(before, 1, config)
    const t = text(explain({ kind: 'forward', steps: 1 }, before, after))
    expect(t).toContain('PublishKafka sent nothing: the link is down')
    expect(t).toMatch(/mapped grew from 762 to 1,524 FlowFiles/)
  })

  it('lists the threshold crossings of a +6 h jump in the order they happened, downstream first', () => {
    const before = entries('normal')
    const after = forward(before, 12, { ...DEFAULT_CONFIG, link: 'down' })
    const lines = explain({ kind: 'forward', steps: 12 }, before, after)
    const order = ['mapped reached', 'hashed reached', 'fetched reached'].map((s) =>
      lines.findIndex((l) => l.includes(s)),
    )
    expect(order.every((i) => i > 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(text(lines)).toContain('so NiFi stopped scheduling JoltTransformRecord, the processor that feeds it')
    expect(text(lines)).toMatch(/Data waits in \d places/)
  })

  it('says what expiration deleted, by kind, and calls it data loss', () => {
    const before = entries('normal')
    const after = forward(before, 12, { ...DEFAULT_CONFIG, link: 'down', expirationMin: 60 })
    const t = text(explain({ kind: 'forward', steps: 12 }, before, after))
    const deleted = (k: 'lims' | 'mes' | 'hist') => after.at(-1)!.state.expired[k] - before.at(-1)!.state.expired[k]
    const all = deleted('lims') + deleted('mes') + deleted('hist')
    expect(t).toContain(
      `Expiration deleted ${fmtCount(all)} FlowFiles from mapped (LIMS ${fmtCount(deleted('lims'))}, MES ${fmtCount(deleted('mes'))}, historian ${fmtCount(deleted('hist'))})`,
    )
    expect(t).toContain('EXPIRE provenance event')
  })

  it('does not claim expiration deleted anything before a FlowFile is old enough', () => {
    const before = entries('normal')
    const after = forward(before, 1, { ...DEFAULT_CONFIG, link: 'down', expirationMin: 240 })
    const t = text(explain({ kind: 'forward', steps: 1 }, before, after))
    expect(t).not.toContain('Expiration deleted')
    expect(t).toContain('no FlowFile there has reached 4 hours yet, so it deleted nothing')
  })

  it('reports a queue falling below its thresholds when the link returns', () => {
    const before = entries('down6h')
    const after = forward(before, 12, DEFAULT_CONFIG)
    expect(text(explain({ kind: 'forward', steps: 12 }, before, after))).toMatch(
      /mapped fell below its thresholds, so JoltTransformRecord is scheduled again/,
    )
  })
})

describe('other actions', () => {
  it('describes the preset situation, not the warm-up', () => {
    const history = entries('down6h')
    const t = text(explain({ kind: 'preset', id: 'down6h', warmup: 6 }, [], history))
    expect(t).toContain('six hours with the link to the centre down')
    expect(t).toContain('mapped reached')
    expect(t).not.toContain('Expiration')
  })

  it('tells the restart restored every queued FlowFile', () => {
    const before = entries('down6h')
    const after = [...before, { ...before.at(-1)!, state: restart(before.at(-1)!.state) }]
    const t = text(explain({ kind: 'restart' }, before, after))
    const queued = CONNECTIONS.reduce((n, conn) => n + count(before.at(-1)!.state.queues[conn]), 0)
    expect(t).toContain(`All ${fmtCount(queued)} queued FlowFiles came back`)
  })

  it('names the clock it went back to on undo', () => {
    const before = entries('normal')
    const t = text(explain({ kind: 'undo' }, before, before.slice(0, -1)))
    expect(t).toContain('back at 2 h 30 min from 3 h 00 min')
  })

  it('says which processor a lower threshold stops at once', () => {
    const history = entries('down6h')
    const shown = history.at(-1)!
    const after = [...history.slice(0, -1), { ...shown, config: { ...shown.config, objectThreshold: 1_000 } }]
    const t = text(explain({ kind: 'settings', before: shown.config }, history, after))
    expect(t).toContain('the object threshold is now 1,000 on every connection')
    expect(t).toContain('so NiFi stops scheduling ListFile now')
  })
})

describe('helpers', () => {
  it('names only the places that hold data', () => {
    const s = entries('normal').at(-1)!.state
    expect(whereItWaits(s, DEFAULT_CONFIG)).toMatch(/^Data waits in 3 places: /)
  })

  it('returns the change in FlowFiles per connection', () => {
    const h = entries('normal')
    const down = step(h.at(-1)!.state, { ...DEFAULT_CONFIG, link: 'down' })
    expect(changedQueues(h.at(-1)!.state, down)).toEqual({ mapped: 762 })
  })
})
