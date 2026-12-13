// Model of the page's running example: frontend calls checkout over HTTP;
// checkout charges the card on a worker thread and sends a message to the
// orders queue; email processes it. Each service exports only its own spans.
// The trace exists because the spans share a trace ID and point at parent span IDs.

export type Service = "frontend" | "checkout" | "email";

/** How context reaches a span from its parent. */
export type Hop = "root" | "local" | "http" | "thread" | "queue";

export interface Scenario {
  /** Before OpenTelemetry: frontend uses Zipkin's Brave (B3 headers), checkout and email a Jaeger client (uber-trace-id). */
  before: boolean;
  /** checkout's SDK has no propagator registered: it ignores the incoming traceparent and writes none into the message. */
  noPropagator: boolean;
  /** The card charge runs on a thread pool that does not carry the current context. */
  threadPoolDropsContext: boolean;
  /** The email consumer reads the message but does not extract context from its headers. */
  queueSkipsExtract: boolean;
  /** frontend's head sampler (10%) kept this request. */
  rootSampled: boolean;
  /** checkout's sampler: the default parentbased_always_on, or always_on, which ignores the parent. */
  checkoutSampler: "parentbased_always_on" | "always_on";
}

export const defaultScenario: Scenario = {
  before: false,
  noPropagator: false,
  threadPoolDropsContext: false,
  queueSkipsExtract: false,
  rootSampled: true,
  checkoutSampler: "parentbased_always_on",
};

export type SpanKind = "SERVER" | "CLIENT" | "INTERNAL" | "PRODUCER" | "CONSUMER";

interface SpanDef {
  spanId: string;
  service: Service;
  name: string;
  kind: SpanKind;
  /** Index in SPANS of the parent when nothing breaks. */
  parentIndex: number | null;
  hop: Hop;
  start: number;
  duration: number;
}

// Span names follow the HTTP and messaging semantic conventions.
const SPANS: SpanDef[] = [
  {
    spanId: "00f067aa0ba902b7",
    service: "frontend",
    name: "POST /cart/checkout",
    kind: "SERVER",
    parentIndex: null,
    hop: "root",
    start: 0,
    duration: 180,
  },
  {
    spanId: "53995c3f42cd8ad8",
    service: "frontend",
    name: "POST",
    kind: "CLIENT",
    parentIndex: 0,
    hop: "local",
    start: 8,
    duration: 162,
  },
  {
    spanId: "b7ad6b7169203331",
    service: "checkout",
    name: "POST /checkout",
    kind: "SERVER",
    parentIndex: 1,
    hop: "http",
    start: 12,
    duration: 153,
  },
  {
    spanId: "3a1f9c0e5d7b2468",
    service: "checkout",
    name: "charge card",
    kind: "INTERNAL",
    parentIndex: 2,
    hop: "thread",
    start: 20,
    duration: 90,
  },
  {
    spanId: "c4e2a81f09b3d756",
    service: "checkout",
    name: "send orders",
    kind: "PRODUCER",
    parentIndex: 2,
    hop: "local",
    start: 115,
    duration: 15,
  },
  {
    spanId: "9d0b7e3c2f1a8465",
    service: "email",
    name: "process orders",
    kind: "CONSUMER",
    parentIndex: 4,
    hop: "queue",
    start: 300,
    duration: 120,
  },
  {
    spanId: "1e6f4d2b8a0c9357",
    service: "email",
    name: "POST",
    kind: "CLIENT",
    parentIndex: 5,
    hop: "local",
    start: 310,
    duration: 100,
  },
];

/** The end of the last span, in ms: the width of the timeline. */
export const TIMELINE_END_MS = Math.max(...SPANS.map((s) => s.start + s.duration));

export const ROOT_TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
// A span that loses its context starts a new trace with a fresh ID.
const NEW_TRACE_IDS = [
  "8e1c5a7d3b9f02e46a1d7c3b5e9f8a20",
  "d2a4f6b8c0e1357924689acebdf01357",
  "6c3e9a1f5b7d2048e6a3c9f1b5d7e204",
];

export interface Span extends SpanDef {
  traceId: string;
  /** Parent span ID, or null for a root span. */
  parentSpanId: string | null;
  /** The sampled flag. With the samplers modelled here, a span is recorded and exported exactly when it is set. */
  sampled: boolean;
  /** The hop where this span lost its parent's context, if it did. */
  lostAt: Hop | null;
  /** Where the span's service sends it. */
  backend: string;
}

function loses(hop: Hop, s: Scenario): boolean {
  return (
    (hop === "http" && (s.before || s.noPropagator)) ||
    (hop === "thread" && s.threadPoolDropsContext) ||
    (hop === "queue" && (s.queueSkipsExtract || (s.noPropagator && !s.before)))
  );
}

function backendOf(service: Service, s: Scenario): string {
  if (!s.before) return "OTLP backend";
  return service === "frontend" ? "Zipkin" : "Jaeger";
}

/** Every span of one checkout request, with the trace and parent each one ends up with. */
export function buildTrace(s: Scenario): Span[] {
  const out: Span[] = [];
  let fresh = 0;
  for (const def of SPANS) {
    const parent = def.parentIndex === null ? null : out[def.parentIndex];
    const backend = backendOf(def.service, s);
    if (parent === null || loses(def.hop, s)) {
      // A new root. Only frontend samples roots at 10%. checkout and email keep
      // the default parentbased_always_on, so a root they start is sampled.
      // Before OpenTelemetry every new root is sampled (simplified).
      const isRequestRoot = parent === null;
      out.push({
        ...def,
        traceId: isRequestRoot ? ROOT_TRACE_ID : NEW_TRACE_IDS[fresh++],
        parentSpanId: null,
        sampled: isRequestRoot && !s.before ? s.rootSampled : true,
        lostAt: isRequestRoot ? null : def.hop,
        backend,
      });
    } else {
      // AlwaysOn ignores the parent's flag; ParentBased copies it.
      const ignoresParent =
        def.service === "checkout" && s.checkoutSampler === "always_on" && !s.before;
      out.push({
        ...def,
        traceId: parent.traceId,
        parentSpanId: parent.spanId,
        sampled: ignoresParent ? true : parent.sampled,
        lostAt: null,
        backend,
      });
    }
  }
  return out;
}

/** The W3C traceparent for a span's context. */
export function traceparent(span: Span): string {
  return `00-${span.traceId}-${span.spanId}-${span.sampled ? "01" : "00"}`;
}

export interface Crossing {
  hop: "http" | "thread" | "queue";
  /** Where the context has to cross. */
  boundary: string;
  /** What the sender attaches, one line per header. */
  carried: string[];
  /** What the receiving side does with it. */
  result: string;
  lost: boolean;
}

/** The three places in the example where context leaves the current thread. */
export function crossings(spans: Span[], s: Scenario): Crossing[] {
  const [, client, checkoutServer, charge, send, process] = spans;
  // Whether context was lost is read from the built spans, so the table cannot
  // disagree with the waterfall.
  const isLost = (receiver: Span) => receiver.lostAt !== null;
  const flag = (span: Span) => (span.sampled ? 1 : 0);

  const http: Crossing = s.before
    ? {
        hop: "http",
        boundary: "HTTP: frontend to checkout",
        carried: [
          `X-B3-TraceId: ${client.traceId}`,
          `X-B3-SpanId: ${client.spanId}`,
          `X-B3-Sampled: ${flag(client)}`,
        ],
        result: "The Jaeger client looks for uber-trace-id, finds none and starts a new trace.",
        lost: isLost(checkoutServer),
      }
    : {
        hop: "http",
        boundary: "HTTP: frontend to checkout",
        carried: [`traceparent: ${traceparent(client)}`],
        result: s.noPropagator
          ? "checkout has no propagator, ignores the header and starts a new trace."
          : `checkout extracts it. Its server span gets parent ${client.spanId}.`,
        lost: isLost(checkoutServer),
      };

  const thread: Crossing = {
    hop: "thread",
    boundary: "Thread pool: checkout request thread to worker",
    carried: [
      s.threadPoolDropsContext
        ? "(task submitted without context)"
        : "(context captured with the task)",
    ],
    result: s.threadPoolDropsContext
      ? 'The worker has no current span. "charge card" starts a new trace.'
      : `"charge card" gets parent ${checkoutServer.spanId}.`,
    lost: isLost(charge),
  };

  const noInject = s.noPropagator && !s.before;
  const queueHeader = s.before
    ? `message header uber-trace-id: ${send.traceId}:${send.spanId}:0:${flag(send)}`
    : noInject
      ? "(no header: checkout has no propagator to inject one)"
      : `message header traceparent: ${traceparent(send)}`;
  const queue: Crossing = {
    hop: "queue",
    boundary: "Queue: checkout to orders to email",
    carried: [queueHeader],
    result: noInject
      ? 'email finds no traceparent. "process orders" starts a new trace.'
      : s.queueSkipsExtract
        ? 'email reads the message but not the header. "process orders" starts a new trace.'
        : `email extracts it. "process orders" gets parent ${send.spanId}.`,
    lost: isLost(process),
  };

  return [http, thread, queue];
}

export interface TraceGroup {
  backend: string;
  traceId: string;
  spans: Span[];
}

/** Exported spans grouped by backend and trace ID, in order of first appearance. */
export function groupTraces(spans: Span[]): TraceGroup[] {
  const groups: TraceGroup[] = [];
  for (const span of spans.filter((x) => x.sampled)) {
    let group = groups.find((g) => g.backend === span.backend && g.traceId === span.traceId);
    if (!group) {
      group = { backend: span.backend, traceId: span.traceId, spans: [] };
      groups.push(group);
    }
    group.spans.push(span);
  }
  return groups;
}

/** True when a span names a parent that its backend never receives. */
export function parentMissing(span: Span, spans: Span[]): boolean {
  if (span.parentSpanId === null) return false;
  const parent = spans.find((x) => x.spanId === span.parentSpanId);
  return !parent || !parent.sampled || parent.backend !== span.backend;
}

/** Number of the span's ancestors that are also in the group. A span whose parent is not in the group has depth 0. */
export function depthIn(span: Span, group: Span[]): number {
  let depth = 0;
  let current = span;
  for (;;) {
    const parent = group.find((x) => x.spanId === current.parentSpanId);
    if (!parent) return depth;
    depth++;
    current = parent;
  }
}
