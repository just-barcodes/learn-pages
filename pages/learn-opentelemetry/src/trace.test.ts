import { describe, expect, it } from 'vitest'
import { buildTrace, boundaryCrossing, noFaults, stepNote, traceparent, tracesOf } from './trace'

describe('buildTrace', () => {
  it('links every span into one trace when nothing breaks', () => {
    const spans = buildTrace(noFaults)
    expect(tracesOf(spans)).toHaveLength(1)
    expect(spans.filter((s) => s.parentSpanId === null)).toHaveLength(1)
    expect(traceparent(spans[1])).toBe('00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01')
  })

  it('splits the email spans into their own trace when the consumer does not extract', () => {
    const traces = tracesOf(buildTrace({ ...noFaults, queueSkipsExtract: true }))
    expect(traces.map((t) => t.map((s) => s.service))).toEqual([
      ['frontend', 'frontend', 'checkout', 'checkout', 'checkout'],
      ['email', 'email'],
    ])
  })

  it('records nothing downstream of an unsampled root when context propagates', () => {
    expect(tracesOf(buildTrace({ ...noFaults, rootUnsampled: true }))).toEqual([])
  })

  it('lets checkout start its own sampled trace when it cannot read the frontend header', () => {
    const traces = tracesOf(buildTrace({ ...noFaults, rootUnsampled: true, propagatorMismatch: true }))
    expect(traces).toHaveLength(1)
    expect(traces[0][0]).toMatchObject({ service: 'checkout', parentSpanId: null, lostAt: 'http' })
  })
})

describe('boundaryCrossing', () => {
  it('shows B3 headers instead of traceparent when the propagators do not match', () => {
    const faults = { ...noFaults, propagatorMismatch: true }
    const spans = buildTrace(faults)
    expect(boundaryCrossing(spans[2], spans, faults)?.sent).toContain('X-B3-TraceId: 4bf92f3577b34da6a3ce929d0e0e4736')
    expect(stepNote(spans[2])).toContain('starts a new trace')
  })
})

describe('each lost hop', () => {
  it('starts its own trace, so three faults give four traces', () => {
    const spans = buildTrace({ ...noFaults, propagatorMismatch: true, threadPoolDropsContext: true, queueSkipsExtract: true })
    expect(new Set(spans.map((s) => s.traceId)).size).toBe(4)
    expect(spans[3]).toMatchObject({ name: 'charge card', parentSpanId: null, lostAt: 'thread' })
  })
})
