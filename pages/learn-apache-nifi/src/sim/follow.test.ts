import { describe, expect, it } from 'vitest'
import {
  availability,
  LAST_STEP,
  lineageStatus,
  MAPPED_REPLAY_EFFECT,
  RAW_REPLAY_EFFECT,
  replayResult,
  stateAfter,
  STEPS,
  type ProvEvent,
} from './follow'
import { FILE, HASH, KAFKA_HEADERS_TEXT, UUID } from './followSteps'

const at = (n: number) => stateAfter(n)
const step = (component: string) => STEPS.findIndex((s) => s.component === component) + 1

describe('the FlowFile and its content', () => {
  it('starts with attributes and no content after ListFile', () => {
    const s = at(1)
    expect(s.flowfiles).toHaveLength(1)
    expect(s.flowfiles[0].claim).toBeNull()
    expect(s.claims).toEqual([])
  })

  it('changes only an attribute when hashing, and keeps one copy of the bytes', () => {
    const s = at(step('Hash content'))
    expect(s.flowfiles[0].attributes['content_SHA-256']).toBe(HASH)
    expect(s.changed[UUID.A]).toEqual(['content_SHA-256'])
    expect(s.claims.map((c) => c.id)).toEqual(['c1'])
  })

  it('sets batch.id and clones in one session, sharing the claim', () => {
    const s = at(step('Extract batch.id'))
    expect(s.added).toEqual([UUID.B])
    expect(s.flowfiles.every((f) => f.attributes['batch.id'] === 'B2412-07')).toBe(true)
    expect(s.events.slice(-2).map((e) => e.type)).toEqual(['ATTRIBUTES_MODIFIED', 'CLONE'])
    expect(s.flowfiles.map((f) => f.claim)).toEqual(['c1', 'c1'])
    expect(s.claims).toEqual([expect.objectContaining({ id: 'c1', refs: ['A', 'B'] })])
  })

  it('puts A on the mapping branch and its clone B on the raw branch, with only batch.id changed on A', () => {
    const s = at(step('Extract batch.id'))
    expect(s.flowfiles.map((f) => [f.name, f.queue])).toEqual([
      ['A', 'to mapping'],
      ['B', 'to raw archive'],
    ])
    expect(s.changed[UUID.A]).toEqual(['batch.id'])
  })

  it('writes the mapped content as a new claim and keeps the raw claim for the clone', () => {
    const s = at(step('Map to common model'))
    expect(s.claims.map((c) => [c.id, c.refs])).toEqual([
      ['c1', ['B']],
      ['c2', ['C']],
    ])
    expect(s.flowfiles.map((f) => f.name).sort()).toEqual(['B', 'C'])
  })

  it('archives a claim once no FlowFile points to it', () => {
    const s = at(step('Send raw'))
    expect(s.claims.find((c) => c.id === 'c1')).toEqual(expect.objectContaining({ archived: true, refs: [] }))
  })

  it('leaves no FlowFile for the file in either NiFi at the end', () => {
    expect(at(LAST_STEP).flowfiles).toEqual([])
  })
})

describe('provenance', () => {
  const events = at(LAST_STEP).events

  it('records the site events in order, from CREATE to SEND', () => {
    const site = events.filter((e) => e.instance === 'site-14').map((e) => e.type)
    expect(site.slice(0, 6)).toEqual([
      'CREATE',
      'FETCH',
      'ATTRIBUTES_MODIFIED',
      'ATTRIBUTES_MODIFIED',
      'ATTRIBUTES_MODIFIED',
      'CLONE',
    ])
    expect(site.filter((t) => t === 'SEND')).toHaveLength(2)
  })

  it('links clone, fork and join to their other FlowFiles', () => {
    const byType = (t: ProvEvent['type']) => events.find((e) => e.type === t)!
    expect(byType('CLONE').children).toEqual([UUID.B])
    expect(byType('FORK').children).toEqual([UUID.C])
    expect(byType('JOIN').parents).toContain(UUID.E)
  })

  it('starts the central events with new uuids, linked to the site only by attributes', () => {
    const central = events.filter((e) => e.instance === 'central')
    const siteUuids = new Set(events.filter((e) => e.instance === 'site-14').map((e) => e.flowfile))
    expect(central[0].type).toBe('RECEIVE')
    expect(central.every((e) => !siteUuids.has(e.flowfile))).toBe(true)
    expect(central[0].attributes['content_SHA-256']).toBe(HASH)
  })

  const centralReceives = events.filter((e) => e.instance === 'central' && e.type === 'RECEIVE')

  it('has more than one central RECEIVE', () => {
    expect(centralReceives.length).toBeGreaterThan(1)
  })

  it.each(centralReceives.map((e) => [e.id, e.attributes] as const))(
    'carries the Kafka headers on central RECEIVE %s',
    (_id, attributes) => {
      expect(attributes).toEqual(
        expect.objectContaining({ filename: FILE, 'site.id': '14', 'batch.id': 'B2412-07', 'content_SHA-256': HASH }),
      )
    },
  )

  it('lists the Kafka header names', () => {
    expect(KAFKA_HEADERS_TEXT).toBe('filename, site.id, batch.id and content_SHA-256')
  })

  it('names the Kafka headers in the Send raw step text', () => {
    expect(STEPS.find((s) => s.component === 'Send raw')?.text).toContain(KAFKA_HEADERS_TEXT)
  })

  it('numbers events in the order they were recorded', () => {
    expect(events.map((e) => e.id)).toEqual(events.map((_, i) => i + 1))
  })
})

describe('retention', () => {
  it('says whether the bytes outlive the events', () => {
    const first = at(LAST_STEP).events[0]
    expect(lineageStatus(first, null, 2, 'default')).toContain('still on disk')
    expect(lineageStatus(first, null, 10, 'default')).toContain('gone as well')
  })

  it('refuses to replay a JOIN, which has more than one parent', () => {
    const join = at(LAST_STEP).events.find((e) => e.type === 'JOIN')!
    const a = availability(join, 0, 'default')
    expect(a.replay).toBe(false)
    expect(a.reason).toContain('more than one parent')
  })

  const events = at(LAST_STEP).events
  const send = events.find((e) => e.type === 'SEND' && e.component === 'Send raw')!

  it('allows replay of the raw send on the day it happened', () => {
    expect(availability(send, 0, 'default')).toEqual(expect.objectContaining({ lineage: true, replay: true }))
  })

  it('loses lineage and replay after two days with default retention', () => {
    expect(availability(send, 2, 'default')).toEqual(expect.objectContaining({ lineage: false, replay: false }))
  })

  it('keeps lineage but not replay once the archive aged off with raised provenance retention', () => {
    const a = availability(send, 10, 'raised')
    expect(a).toEqual(expect.objectContaining({ lineage: true, replay: false }))
    expect(a.reason).toContain('content archive keeps bytes for 7 days')
  })

  it('never replays an event without content or a source event', () => {
    expect(availability(events[0], 0, 'raised').replay).toBe(false)
    const receive = events.find((e) => e.type === 'RECEIVE')!
    expect(availability(receive, 0, 'raised').replay).toBe(false)
  })

  it('loses everything once the raised provenance retention passed', () => {
    expect(availability(send, 45, 'raised').lineage).toBe(false)
  })
})

describe('replay', () => {
  const eventOf = (component: string) => stateAfter(LAST_STEP).events.find((e) => e.component === component)!

  it('names only the raw effect for a replay on the raw branch', () => {
    const text = replayResult(eventOf('Write raw copy'), 'D')
    expect(text).toContain(RAW_REPLAY_EFFECT)
    expect(text).not.toContain(MAPPED_REPLAY_EFFECT)
  })

  it('names only the table effect for a replay on the mapped branch', () => {
    const text = replayResult(eventOf('Send mapped'), 'C')
    expect(text).toContain(MAPPED_REPLAY_EFFECT)
    expect(text).not.toContain(RAW_REPLAY_EFFECT)
  })

  const BRANCH: Record<string, string> = {
    FetchFile: 'both',
    'Hash content': 'both',
    'Set site.id': 'both',
    'Extract batch.id': 'both',
    'Map to common model': 'mapped',
    'Send mapped': 'mapped',
    'Merge results': 'mapped',
    'Write to table': 'mapped',
    'Send raw': 'raw',
    'Write raw copy': 'raw',
  }

  it.each(
    stateAfter(LAST_STEP)
      .events.filter((e) => e.replayInto !== null)
      .map((e) => [e.type, e.replayInto!.feeds, e.replayInto!.branch] as const),
  )('%s into %s runs the %s branch', (_type, feeds, branch) => {
    expect(branch).toBe(BRANCH[feeds])
  })

  it('names both effects for a replay before the clone', () => {
    const text = replayResult(eventOf('Hash content'), 'A')
    expect(text).toContain(RAW_REPLAY_EFFECT)
    expect(text).toContain(MAPPED_REPLAY_EFFECT)
  })
})
