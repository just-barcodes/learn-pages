import { TraceBuilder } from "../trace/TraceBuilder";

const GOALS = [
  <>
    Explain what happens when instrumented code starts a span: API vs SDK, tracer provider, span
    processor, exporter, and what a no-op API does without an SDK.
  </>,
  <>
    Follow a trace across services: trace and span IDs, parent-child links, W3C{" "}
    <code>traceparent</code> and <code>tracestate</code>, baggage, and predict where context gets
    lost (threads, queues, async, missing propagator).
  </>,
  <>
    Read an OTLP payload: resource, scope and span attributes, semantic conventions, span events,
    links and status, and why the same data reaches any OTLP-capable backend.
  </>,
  <>
    Design a Collector pipeline (receivers, processors, exporters) and decide when you need one:
    batching, tail sampling, attribute redaction, fan-out to several backends.
  </>,
  <>Decide on sampling: head vs tail, parent-based, what a sampled flag means downstream.</>,
  <>
    Debug missing or broken telemetry: no SDK registered, wrong exporter endpoint or protocol,
    broken propagation, dropped spans in the batch processor, sampling that drops what you need.
  </>,
];

export function RequestSection() {
  return (
    <>
      <div className="model">
        <p>
          OpenTelemetry has two halves. Your code and its libraries call a thin API. An SDK, which
          the application installs, decides what to record, batches it and exports it as OTLP,
          OpenTelemetry’s wire protocol. Without an SDK the API does nothing.
        </p>
        <p>
          Context travels with the work: a trace ID, a span ID and a sampled flag, in memory inside
          a process and in headers between processes. Each service exports only its own spans. A
          backend assembles the trace later by matching IDs. The Collector is an optional OTLP
          router between the services and the backend.
        </p>
      </div>

      <dl className="about">
        <dt>For</dt>
        <dd>
          Developers who have used OpenTelemetry libraries that instrument code for them and want to
          know what those libraries do. You know HTTP, threads and message queues.
        </dd>
        <dt>Covers</dt>
        <dd>
          The API and SDK, context propagation, OTLP, sampling and the Collector, with traces in
          depth and metrics and logs briefly. How tracing worked before OpenTelemetry comes in where
          it explains a design choice.
        </dd>
        <dt>Leaves out</dt>
        <dd>
          Vendor comparisons, per-language API reference (see the{" "}
          <a href="https://opentelemetry.io/docs/languages/">language docs</a>), full Kubernetes
          deployment guides (section 7 has one paragraph; the{" "}
          <a href="https://opentelemetry.io/docs/platforms/kubernetes/">Kubernetes docs</a> have the
          rest), profiling (still in development) and eBPF instrumentation (see{" "}
          <a href="https://opentelemetry.io/docs/zero-code/obi/">OBI</a>).
        </dd>
        <dt>Versions</dt>
        <dd>
          <a href="https://github.com/open-telemetry/opentelemetry-specification/tree/v1.63.0">
            OpenTelemetry specification 1.63.0
          </a>
          ,{" "}
          <a href="https://github.com/open-telemetry/opentelemetry-proto/tree/v1.12.0">
            OTLP 1.12.0
          </a>
          ,{" "}
          <a href="https://github.com/open-telemetry/semantic-conventions/tree/v1.45.0">
            semantic conventions 1.45.0
          </a>
          , <a href="https://www.w3.org/TR/trace-context/">W3C Trace Context</a> (Level 1, a
          Recommendation), <a href="https://www.w3.org/TR/baggage/">W3C Baggage</a> (Candidate
          Recommendation), and the{" "}
          <a href="https://github.com/open-telemetry/opentelemetry-collector/releases/tag/v0.167.0">
            Collector 0.167.0
          </a>
          .
        </dd>
      </dl>

      <h2>After this page you can</h2>
      <ol className="goals">
        {GOALS.map((goal, i) => (
          <li key={i}>{goal}</li>
        ))}
      </ol>
      <p>Metrics and logs get a short section: the same model applied to other signals.</p>

      <h2 id="example">One request, three services</h2>
      <p>
        The page follows one request through a small shop. A customer presses Buy.{" "}
        <code>frontend</code> handles <code>POST /cart/checkout</code> and calls{" "}
        <code>checkout</code> over HTTP. <code>checkout</code> charges the card on a worker thread,
        sends a message to the <code>orders</code> queue and answers. A moment later,{" "}
        <code>email</code> takes the message and calls a mail API.
      </p>
      <p>A tracing backend shows the request like this:</p>
      <TraceBuilder controls={[]} />
      <p>
        These seven spans come from three processes: <code>frontend</code> exported two,{" "}
        <code>checkout</code> three and <code>email</code> two, each service in its own export
        request at a different time. No service sent the whole trace. The backend built this
        waterfall by collecting every span with trace ID <code>4bf92f35…</code> and nesting each one
        under the span its parent ID names.
      </p>
      <p>
        So the trace holds together only if every process gets two things right: it learns the trace
        ID and parent span ID from its caller, and its spans reach the backend. The rest of the page
        is about those two things. Section 3 shows what the SDK does when a span starts, section 4
        how the IDs cross the three boundaries in this request, section 5 what an export contains,
        and section 6 who decides which spans are kept.
      </p>
    </>
  );
}
