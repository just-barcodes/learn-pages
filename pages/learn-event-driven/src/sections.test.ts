import { describe, expect, it } from 'vitest'
import { BROKERS, brokersWithAllTraits, filterSummary, type Broker, type Trait } from './brokers'
import { VERSIONS } from './meta'
import { SECTIONS } from './sections'

describe('page structure', () => {
  it('has unique section ids', () => {
    const ids = SECTIONS.map((s) => s.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })

  it('places the database streaming chapter in the guide after the saga and before the pitfalls', () => {
    const ids = SECTIONS.map((s) => s.id)
    const expected = ['saga', 'cdc', 'pitfalls']
    const start = ids.indexOf('saga')
    expect(ids.slice(start, start + expected.length)).toEqual(expected)
  })

  it('keeps the reference sections after the guide', () => {
    const firstReference = SECTIONS.findIndex((s) => s.isReference)
    expect(SECTIONS.slice(firstReference).every((s) => s.isReference)).toBe(true)
  })
})

describe('broker comparison filter', () => {
  const broker = (id: string, traits: Trait[]): Broker => ({ ...BROKERS[0], id, traits })
  const FIXTURE = [broker('a', ['replay', 'keyOrder']), broker('b', ['replay']), broker('c', ['keyOrder', 'route'])]
  const ids = (required: Trait[]) => brokersWithAllTraits(required, FIXTURE).map((b) => b.id)

  it('shows every broker when nothing is required', () => {
    expect(ids([])).toEqual(['a', 'b', 'c'])
  })

  it('needs every ticked trait, not any of them', () => {
    expect(ids(['replay', 'keyOrder'])).toEqual(['a'])
  })

  it('narrows the real table to the stores that append at an expected version', () => {
    expect(brokersWithAllTraits(['conditional']).map((b) => b.id)).toEqual(['nats', 'kurrentdb'])
  })
})

describe('broker data', () => {
  it('gives every broker a unique id', () => {
    const ids = BROKERS.map((b) => b.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })

  it.each(BROKERS)('$id cites at least one https source, each once', (broker) => {
    const urls = broker.sources.map((s) => s.url)
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.filter((u) => !u.startsWith('https://'))).toEqual([])
    expect(urls.filter((u, i) => urls.indexOf(u) !== i)).toEqual([])
  })
})

describe('route trait', () => {
  it.each(['kafka', 'pulsar', 'redis-pubsub'])(
    'is missing for %s, which selects whole topics or channels by name',
    (id) => {
      expect(BROKERS.find((b) => b.id === id)?.traits).not.toContain('route')
    },
  )
})

describe('versions named in the opening', () => {
  it.each([
    ['Kafka', 'kafka'],
    ['RabbitMQ', 'rabbitmq'],
    ['NATS', 'nats'],
    ['KurrentDB', 'kurrentdb'],
    ['Pulsar', 'pulsar'],
    ['Redis', 'redis-streams'],
  ])('match the %s fact sheet', (shortName, id) => {
    const broker = BROKERS.find((b) => b.id === id)
    expect(VERSIONS).toContain(`${shortName} ${broker?.version}`)
  })
})

describe('the comparison filter summary', () => {
  it.each([
    [0, 11, 'All 11 brokers shown.'],
    [1, 0, 'No broker has this; all 11 are dimmed.'],
    [2, 0, 'No broker has all of these; all 11 are dimmed.'],
    [1, 11, 'All 11 brokers have this.'],
    [1, 1, '1 of 11 brokers has this; the rest are dimmed.'],
    [2, 3, '3 of 11 brokers have all of these; the rest are dimmed.'],
    [2, 11, 'All 11 brokers have all of these.'],
    [2, 1, '1 of 11 brokers has all of these; the rest are dimmed.'],
  ])('with %i ticked and %i matching says %s', (ticked, matching, text) => {
    expect(filterSummary({ ticked, matching, total: 11 })).toBe(text)
  })
})
