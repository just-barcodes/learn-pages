// Rough model of the checkout example for the trace builder sketch.
// frontend calls checkout over HTTP; checkout charges the card on a thread pool
// and puts a message on a queue for email. Each service exports its own spans;
// the trace exists only because they share a trace ID and parent span IDs.

export type Service = 'frontend' | 'checkout' | 'email'

/** How context reaches a span from its parent. */
export type Hop = 'root' | 'local' | 'http' | 'thread' | 'queue'

/** Faults the reader can switch on. Each names what goes wrong. */
export interface Faults {
  /** Frontend sends Zipkin B3 headers, checkout only reads W3C traceparent (the pre-OpenTelemetry mix). */
  propagatorMismatch: boolean
  /** The card charge runs on a thread pool that does not carry the current context. */
  threadPoolDropsContext: boolean
  /** The email consumer reads the message but does not extract context from its headers. */
  queueSkipsExtract: boolean
  /** The frontend's head sampler drops this request (sampled flag 00). */
  rootUnsampled: boolean
}

export const noFaults: Faults = {
  propagatorMismatch: false,
  threadPoolDropsContext: false,
  queueSkipsExtract: false,
  rootUnsampled: false,
}

interface SpanDef {
  spanId: string
  service: Service
  name: string
  kind: 'SERVER' | 'CLIENT' | 'INTERNAL' | 'PRODUCER' | 'CONSUMER'
  /** Index in SPANS of the parent this span has when nothing breaks. */
  parentIndex: number | null
  hop: Hop
  start: number
  duration: number
  /** What happens at this step when context arrives intact. */
  note: string
}

const SPANS: SpanDef[] = [
  { spanId: '00f067aa0ba902b7', service: 'frontend', name: 'POST /cart/checkout', kind: 'SERVER', parentIndex: null, hop: 'root', start: 0, duration: 180,
    note: 'frontend receives the request. No incoming traceparent, so this is a root span and the head sampler decides.' },
  { spanId: '53995c3f42cd8ad8', service: 'frontend', name: 'POST', kind: 'CLIENT', parentIndex: 0, hop: 'local', start: 8, duration: 162,
    note: 'frontend calls checkout and injects its context into the HTTP headers.' },
  { spanId: 'b7ad6b7169203331', service: 'checkout', name: 'POST /checkout', kind: 'SERVER', parentIndex: 1, hop: 'http', start: 12, duration: 153,
    note: 'checkout extracts the header and starts a server span under frontend’s client span.' },
  { spanId: '3a1f9c0e5d7b2468', service: 'checkout', name: 'charge card', kind: 'INTERNAL', parentIndex: 2, hop: 'thread', start: 20, duration: 90,
    note: 'checkout charges the card on a worker thread that received the context with the task.' },
  { spanId: 'c4e2a81f09b3d756', service: 'checkout', name: 'orders publish', kind: 'PRODUCER', parentIndex: 2, hop: 'local', start: 115, duration: 15,
    note: 'checkout publishes to the orders queue and writes traceparent into the message headers.' },
  { spanId: '9d0b7e3c2f1a8465', service: 'email', name: 'orders process', kind: 'CONSUMER', parentIndex: 4, hop: 'queue', start: 300, duration: 120,
    note: 'Later, email takes the message and extracts the context from its headers.' },
  { spanId: '1e6f4d2b8a0c9357', service: 'email', name: 'send email', kind: 'CLIENT', parentIndex: 5, hop: 'local', start: 310, duration: 100,
    note: 'email sends the mail, a child span inside its own process.' },
]

/** The end of the last span, in ms: the width of the timeline. */
export const TIMELINE_END_MS = Math.max(...SPANS.map((s) => s.start + s.duration))

const ROOT_TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
// A span that loses its context starts a new trace with a fresh ID.
const NEW_TRACE_IDS = [
  '8e1c5a7d3b9f02e46a1d7c3b5e9f8a20',
  'd2a4f6b8c0e1357924689acebdf01357',
  '6c3e9a1f5b7d2048e6a3c9f1b5d7e204',
]

// Simplified on purpose: with head sampling and a parent-based sampler, the
// traceparent sampled flag, the sampler's decision and whether the span is
// recorded and exported all coincide, so one boolean stands for all three.
export interface Span extends SpanDef {
  traceId: string
  /** Parent span ID, or null for a root span. */
  parentSpanId: string | null
  sampled: boolean
  /** The hop where this span lost its parent's context, if it did. */
  lostAt: Hop | null
}

function loses(hop: Hop, faults: Faults): boolean {
  return (
    (hop === 'http' && faults.propagatorMismatch) ||
    (hop === 'thread' && faults.threadPoolDropsContext) ||
    (hop === 'queue' && faults.queueSkipsExtract)
  )
}

/** Every span of one checkout request, with the trace and parent each one ends up with. */
export function buildTrace(faults: Faults): Span[] {
  const out: Span[] = []
  let fresh = 0
  for (const def of SPANS) {
    const parent = def.parentIndex === null ? null : out[def.parentIndex]
    let span: Span
    if (parent === null || loses(def.hop, faults)) {
      // A new root. Only the frontend root uses the 10% sampler; the others
      // fall back to their service's default and record (simplified).
      const traceId = parent === null ? ROOT_TRACE_ID : NEW_TRACE_IDS[fresh++]
      const sampled = parent === null ? !faults.rootUnsampled : true
      span = { ...def, traceId, parentSpanId: null, sampled, lostAt: parent === null ? null : def.hop }
    } else {
      span = { ...def, traceId: parent.traceId, parentSpanId: parent.spanId, sampled: parent.sampled, lostAt: null }
    }
    out.push(span)
  }
  return out
}

/** The W3C traceparent a span sends to its children across a process boundary. */
export function traceparent(span: Span): string {
  return `00-${span.traceId}-${span.spanId}-${span.sampled ? '01' : '00'}`
}

/** What happens at this span's step, given whether its context arrived. */
export function stepNote(span: Span): string {
  if (!span.lostAt) return span.note
  return `${span.service} finds no context it can use at the ${span.lostAt} hop and starts a new trace.`
}

/** What crosses the boundary into a span from its intended parent, or null within one thread. */
export function boundaryCrossing(span: Span, spans: Span[], faults: Faults): { boundary: string; sent: string } | null {
  if (span.parentIndex === null) return null
  const from = spans[span.parentIndex]
  switch (span.hop) {
    case 'http':
      return {
        boundary: 'HTTP  frontend → checkout',
        sent: faults.propagatorMismatch
          ? `X-B3-TraceId: ${from.traceId}\nX-B3-SpanId: ${from.spanId}\nX-B3-Sampled: ${from.sampled ? 1 : 0}`
          : `traceparent: ${traceparent(from)}`,
      }
    case 'thread':
      return {
        boundary: 'thread pool  checkout → worker',
        sent: faults.threadPoolDropsContext ? '(context not captured)' : '(context captured with the task)',
      }
    case 'queue':
      return { boundary: 'queue  checkout → orders → email', sent: `message header traceparent: ${traceparent(from)}` }
    default:
      return null
  }
}

/** Spans grouped by trace ID, in order of first appearance; only recorded spans. */
export function tracesOf(spans: Span[]): Span[][] {
  const groups = new Map<string, Span[]>()
  for (const span of spans.filter((s) => s.sampled)) {
    const group = groups.get(span.traceId) ?? []
    group.push(span)
    groups.set(span.traceId, group)
  }
  return [...groups.values()]
}

export const FAULT_LABELS: Record<keyof Faults, string> = {
  propagatorMismatch: 'Before OpenTelemetry: frontend sends B3, checkout reads traceparent',
  threadPoolDropsContext: 'Thread pool without context',
  queueSkipsExtract: 'Queue consumer does not extract',
  rootUnsampled: 'Frontend samples 10%, this request is not in it',
}
