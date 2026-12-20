import { describe, expect, it } from 'vitest'
import {
  CONNECTIONS,
  count,
  DEFAULT_CONFIG,
  emptyState,
  fmtBytes,
  GB,
  isFull,
  KINDS,
  MB,
  presetById,
  processorStatus,
  queuedBytes,
  restart,
  runPreset,
  step,
  summarize,
  verdict,
  type Batch,
  type Config,
  type Kind,
  type PresetId,
  type State,
} from './flow'

const preset = presetById
const states = (id: PresetId) => runPreset(preset(id)).map((e) => e.state)
const end = (id: PresetId) => states(id).at(-1)!

/** Every file that arrived is unlisted, in a queue, sent or expired. */
function accounted(s: State): number {
  const queued = CONNECTIONS.reduce((n, c) => n + count(s.queues[c]), 0)
  const expired = s.expired.lims + s.expired.mes + s.expired.hist
  return count(s.unlisted) + queued + s.sent.count + expired
}

function countOfKind(queue: Batch[], kind: Kind): number {
  return count(queue.filter((b) => b.kind === kind))
}

const LARGEST_NORMAL_FLOWFILE = KINDS.hist.bytes
const ARRIVALS_PER_STEP = KINDS.lims.perStep + KINDS.mes.perStep + KINDS.hist.perStep

describe('normal day', () => {
  const s = end('normal')

  it.each(CONNECTIONS)('keeps %s below its thresholds', (conn) => {
    expect(isFull(conn, s.queues[conn], DEFAULT_CONFIG)).toBe(false)
  })

  it('schedules every processor and sends data to the centre', () => {
    expect(processorStatus(s, DEFAULT_CONFIG).every((p) => p.scheduled)).toBe(true)
    expect(s.sent.count).toBeGreaterThan(0)
    expect(accounted(s)).toBe(s.arrived)
  })

  it.each(CONNECTIONS)('holds one step of arrivals in %s after the warm-up', (conn) => {
    expect(count(s.queues[conn])).toBe(ARRIVALS_PER_STEP)
  })

  it('shows listed FlowFiles with no content', () => {
    expect(queuedBytes('listed', s.queues.listed)).toBe(0)
  })
})

describe('link down six hours', () => {
  const history = states('down6h')
  const config = preset('down6h').config
  const s = history.at(-1)!

  it('loses nothing: every file is still somewhere', () => {
    history.forEach((h, i) => expect(accounted(h), `step ${i}`).toBe(h.arrived))
    expect(s.expired).toEqual({ lims: 0, mes: 0, hist: 0 })
  })

  it('fills the send connection first, then the queues before it', () => {
    const firstFull = (conn: 'mapped' | 'hashed' | 'fetched') =>
      history.findIndex((h) => isFull(conn, h.queues[conn], config))
    expect(firstFull('mapped')).toBeGreaterThan(0)
    expect(firstFull('hashed')).toBeGreaterThan(firstFull('mapped'))
    expect(firstFull('fetched')).toBeGreaterThan(firstFull('hashed'))
  })

  it('stops scheduling the processors before a full queue, but not the send', () => {
    const notScheduled = summarize(s, config).notScheduled
    expect(notScheduled).toEqual(expect.arrayContaining(['map', 'hash', 'fetch']))
    expect(notScheduled).not.toContain('publish')
  })

  it('lets a per-FlowFile processor pass the size threshold by at most one FlowFile', () => {
    history.forEach((h, i) =>
      expect(queuedBytes('mapped', h.queues.mapped), `step ${i}`).toBeLessThanOrEqual(
        config.sizeThreshold + LARGEST_NORMAL_FLOWFILE,
      ),
    )
  })

  it('pairs warm-up states with the default settings, so stepping back shows the link up', () => {
    const entries = runPreset(preset('down6h'))
    expect(entries[preset('down6h').warmup].config.link).toBe('up')
    expect(entries.at(-1)!.config.link).toBe('down')
  })
})

describe('object threshold', () => {
  const config: Config = { ...DEFAULT_CONFIG, link: 'down', countThreshold: 500, sizeThreshold: 100 * GB }
  const run = (from: State, steps: number) => {
    let s = from
    for (let i = 0; i < steps; i++) s = step(s, config)
    return s
  }
  const s = run(emptyState(), 8)

  it('stops mapped exactly at the object threshold', () => {
    expect(count(s.queues.mapped)).toBe(500)
    expect(summarize(s, config).notScheduled).toContain('map')
  })

  it('lets ListFile emit its whole listing once, past the object threshold', () => {
    expect(count(s.queues.listed)).toBeGreaterThan(config.countThreshold + 1)
  })
})

describe('prioritizer', () => {
  // mapped holds an older historian file ahead of more LIMS results than one slow step can send (600).
  const backlog: State = {
    ...emptyState(),
    queues: {
      ...emptyState().queues,
      mapped: [
        { kind: 'hist', count: 1, bytesEach: 150 * MB, enteredAt: 0 },
        { kind: 'lims', count: 700, bytesEach: 48 * 1024, enteredAt: 30 },
      ],
    },
  }
  const sendOnce = (prioritizer: Config['prioritizer']) =>
    step(backlog, { ...DEFAULT_CONFIG, link: 'slow', prioritizer }, [])

  it('sends quality results before the older historian file with the priority prioritizer', () => {
    const s = sendOnce('priority')
    expect(countOfKind(s.queues.mapped, 'lims')).toBe(100)
    expect(countOfKind(s.queues.mapped, 'hist')).toBe(1)
  })

  it('sends in queue order without a prioritizer', () => {
    const s = sendOnce('none')
    expect(countOfKind(s.queues.mapped, 'hist')).toBe(0)
    expect(countOfKind(s.queues.mapped, 'lims')).toBe(101)
  })
})

describe('slow link', () => {
  it('still sends a FlowFile larger than one step of link capacity', () => {
    const s: State = {
      ...emptyState(),
      queues: { ...emptyState().queues, mapped: [{ kind: 'hist', count: 1, bytesEach: 2 * GB, enteredAt: 0 }] },
    }
    const next = step(s, { ...DEFAULT_CONFIG, link: 'slow' }, [])
    expect(count(next.queues.mapped)).toBe(0)
  })

  it('says FlowFiles collect in mapped while the slow link falls behind', () => {
    const config: Config = { ...DEFAULT_CONFIG, link: 'slow' }
    let s = end('normal')
    for (let i = 0; i < 2; i++) s = step(s, config)
    expect(verdict(s, config)).toContain('collect in mapped')
  })
})

describe('expiration one hour', () => {
  const config = preset('expire1h').config
  const s = end('expire1h')

  it('removes FlowFiles only by expiration, and accounts for them', () => {
    expect(summarize(s, config).expired).toBeGreaterThan(0)
    expect(accounted(s)).toBe(s.arrived)
  })

  it('keeps a FlowFile at the expiration age and removes it one step later', () => {
    // A FlowFile reaches mapped three steps after listing; the model ignores those 90 minutes.
    const atLimit: State = {
      ...emptyState(),
      t: 120,
      queues: { ...emptyState().queues, mapped: [{ kind: 'lims', count: 10, bytesEach: 1, enteredAt: 0 }] },
    }
    const kept = step(atLimit, config, [])
    expect(count(kept.queues.mapped)).toBe(10)
    expect(count(step(kept, config, []).queues.mapped)).toBe(0)
  })

  it('reports the expired FlowFiles as deleted data', () => {
    expect(verdict(s, config)).toContain('EXPIRE events')
    expect(verdict(s, config)).not.toContain('reached a threshold yet')
  })
})

describe('one 2 GB historian export', () => {
  const history = states('bigExport')

  it('passes the 1 GB size threshold of fetched with one FlowFile', () => {
    const over = history.find((h) => queuedBytes('fetched', h.queues.fetched) > GB)
    expect(over).toBeDefined()
    expect(countOfKind(over!.queues.fetched, 'hist')).toBeLessThanOrEqual(KINDS.hist.perStep + 1)
  })

  it('drains the export by the end of the run', () => {
    const last = history.at(-1)!
    for (const conn of CONNECTIONS) expect(queuedBytes(conn, last.queues[conn])).toBeLessThan(GB)
  })
})

describe('restart and purity', () => {
  const s = end('down6h')

  it('keeps queued data across a restart and clears the last-step counters', () => {
    const r = restart(s)
    expect(r.queues).toEqual(s.queues)
    expect(Object.values(r.moved).every((t) => t.count === 0)).toBe(true)
  })

  it('does not change the state it steps from', () => {
    const before = structuredClone(s)
    step(s, DEFAULT_CONFIG)
    restart(s)
    expect(s).toEqual(before)
  })
})

describe('fmtBytes', () => {
  it.each([
    [0, '0 bytes'],
    [1023, '1023 bytes'],
    [1024, '1 KB'],
    [812 * MB, '812 MB'],
    [1.5 * GB, '1.5 GB'],
  ])('formats %d as %s, in binary units like NiFi', (n, text) => {
    expect(fmtBytes(n)).toBe(text)
  })
})
