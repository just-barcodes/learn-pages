// Shared mockup copy. Every direction shows the same opening and section flow;
// only the look and the page flow differ. Section text is draft, not final.

export const TITLE = 'OpenTelemetry under the hood'

export const AUDIENCE =
  'For developers who have used OpenTelemetry libraries that "do it for you" and want to know what they actually do.'

export const SCOPE =
  'Covers the API, SDK, context propagation, OTLP, sampling and the Collector, with traces in depth and metrics and logs briefly. Leaves out vendor comparisons, per-language API reference, Kubernetes deployment guides, profiling and eBPF.'

export const VERSION = 'Version covered: [to confirm in the build: specification, OTLP and Collector releases]'

export const GOALS = [
  'Explain what happens when code starts a span: API, SDK, tracer provider, span processor, exporter, and what the API does with no SDK installed.',
  'Follow a trace across services by its IDs and the traceparent header, and predict where context gets lost.',
  'Read an OTLP export: resource, scope and span attributes, and why any OTLP backend can use it.',
  'Design a Collector pipeline and decide when you need one.',
  'Choose between head and tail sampling and predict what a parent-based sampler records downstream.',
  'Debug missing telemetry in a fixed order of checks.',
]

export interface Section {
  id: string
  heading: string
  /** Index into GOALS (0-based) of the goals the section serves. */
  goalIndexes: number[]
  draft: string
  /** One line on how it was done before OpenTelemetry, where it helps. */
  before?: string
}

export const SECTIONS: Section[] = [
  {
    id: 'request',
    heading: 'One request, three services',
    goalIndexes: [1, 4, 5],
    draft:
      'frontend calls checkout over HTTP; checkout puts a message on a queue for email. A backend shows the trace as a waterfall. No service ever sent it "the trace".',
  },
  {
    id: 'before',
    heading: 'Before OpenTelemetry, and what it changed',
    goalIndexes: [0, 1, 2, 3],
    draft:
      'The same flow with a vendor agent per service, B3 headers here and a Jaeger client there, StatsD for metrics. A table maps each piece to what replaced it: one API, W3C Trace Context, OTLP, the Collector.',
  },
  {
    id: 'sdk',
    heading: 'API and SDK: what startSpan actually does',
    goalIndexes: [0],
    draft:
      'Tracer provider, tracer, span, span processor, exporter. The API alone records nothing. Batch versus simple processor, queue size, shutdown.',
    before: 'Before: each vendor agent was API and implementation in one.',
  },
  {
    id: 'context',
    heading: 'Context: how the trace crosses boundaries',
    goalIndexes: [1],
    draft:
      'In-process context, propagators, traceparent byte by byte, tracestate and baggage. The three places the example loses context: a thread pool, the queue, a missing propagator.',
    before: 'Before: B3, uber-trace-id and vendor headers that did not understand each other.',
  },
  {
    id: 'otlp',
    heading: 'What goes over the wire: OTLP',
    goalIndexes: [2],
    draft:
      'One real export request from checkout, annotated: resource, scope, spans, attributes, events, links, status. Why service.name matters.',
  },
  {
    id: 'sampling',
    heading: 'Sampling',
    goalIndexes: [4],
    draft:
      'Head sampling at the root, parent-based samplers downstream, the sampled flag in traceparent. Tail sampling in the Collector and what it costs.',
  },
  {
    id: 'collector',
    heading: 'The Collector',
    goalIndexes: [3],
    draft:
      'Receivers, processors, exporters, one pipeline per signal. Agent or gateway. Kubernetes and auto-instrumentation in a paragraph each.',
  },
  {
    id: 'signals',
    heading: 'Metrics and logs, briefly',
    goalIndexes: [0, 2],
    draft:
      'The same API, SDK and OTLP split. Instruments, aggregation and temporality; the log bridge and trace IDs on log records.',
  },
  {
    id: 'missing',
    heading: 'When telemetry goes missing',
    goalIndexes: [5],
    draft:
      'A checklist in order: SDK registered, exporter endpoint and protocol (4317 gRPC, 4318 HTTP), propagation, batch queue drops, sampling.',
  },
]
