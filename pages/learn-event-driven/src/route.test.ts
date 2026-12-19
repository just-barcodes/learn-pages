import { describe, expect, it } from 'vitest'
import { parseRoute } from './route'

const IDS = ['three-questions', 'brokers', 'choosing']

describe('parseRoute', () => {
  it('falls back to the first section for an empty or unknown hash', () => {
    expect(parseRoute('', IDS)).toEqual({ sectionId: 'three-questions', anchor: null })
    expect(parseRoute('#/nope/kafka', IDS)).toEqual({ sectionId: 'three-questions', anchor: null })
  })

  it('reads a section and an anchor inside it', () => {
    expect(parseRoute('#/brokers', IDS)).toEqual({ sectionId: 'brokers', anchor: null })
    expect(parseRoute('#/brokers/kafka', IDS)).toEqual({ sectionId: 'brokers', anchor: 'kafka' })
    expect(parseRoute('#/choosing/', IDS)).toEqual({ sectionId: 'choosing', anchor: null })
  })
})

describe('parseRoute anchors', () => {
  it('decodes a percent-encoded anchor', () => {
    expect(parseRoute('#/brokers/sheet%2Dkafka', IDS).anchor).toBe('sheet-kafka')
  })

  it('keeps a malformed anchor as written instead of throwing', () => {
    expect(parseRoute('#/brokers/100%', IDS)).toEqual({ sectionId: 'brokers', anchor: '100%' })
  })

  it('keeps the slashes of a nested anchor', () => {
    expect(parseRoute('#/brokers/a/b', IDS).anchor).toBe('a/b')
  })
})
