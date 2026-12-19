import { TraceBuilder } from "../trace/TraceBuilder";

const SPEC = "https://opentelemetry.io/docs/specs/otel";
const JAVA_CONTEXT =
  "https://github.com/open-telemetry/opentelemetry-java/blob/v1.69.0/context/src/main/java/io/opentelemetry/context/Context.java";
const TRACE_CONTEXT = "https://www.w3.org/TR/trace-context";

export function Context() {
  return (
    <>
      <p className="before-note">
        Before: B3, <code>uber-trace-id</code> and vendor headers. A service understood only the
        headers its own library knew.
      </p>
      <p>
        A span’s context holds a trace ID, a span ID, trace flags and an optional{" "}
        <code>tracestate</code> (explained below). Context has to reach every place where a child
        span starts. Inside a process, the language runtime carries it. Between processes, a
        propagator writes it into headers and reads it back.
      </p>

      <h2>Inside a process</h2>
      <p>
        Starting a span with <code>start_as_current_span</code> puts it in the current{" "}
        <a href={`${SPEC}/context/`}>context</a> for the code inside the block. Where that context
        lives depends on the language: a thread-local in Java, <code>contextvars</code> in Python,{" "}
        <code>AsyncLocalStorage</code> in Node.js. Go has no implicit storage; you pass{" "}
        <code>context.Context</code> as the first argument yourself.
      </p>
      <p>
        Implicit storage follows the code only along paths the runtime or the instrumentation knows
        about. Hand a task to a thread pool and the worker thread has its own, empty thread-local.
        In Java you wrap the executor with{" "}
        <a href={JAVA_CONTEXT}>
          <code>Context.taskWrapping(executor)</code>
        </a>
        , or the task with{" "}
        <a href="https://opentelemetry.io/docs/languages/java/api/#context">
          <code>Context.current().wrap(task)</code>
        </a>
        ; the{" "}
        <a href="https://github.com/open-telemetry/opentelemetry-java-instrumentation/tree/v2.34.0/instrumentation/executors">
          Java agent instruments common executors
        </a>{" "}
        for you. Any hand-off the instrumentation does not know, such as your own work queue or a
        callback registered with a native library, needs the same treatment.
      </p>
      <p>
        Async code has the same problem in another form. Within one task, the runtime carries
        context across <code>await</code>. A library may store a callback and run it later from its
        own task or loop iteration. The callback then runs in whatever context is current at that
        moment, unless the library or its instrumentation captured the context at registration. The
        symptom is the same as with a thread pool: a span with no parent, or the wrong one.
      </p>

      <h2>Between processes</h2>
      <p>
        A <a href={`${SPEC}/context/api-propagators/`}>propagator</a> has two operations.{" "}
        <code>inject</code> writes the current context into a carrier, such as HTTP headers or
        message headers. <code>extract</code> reads it back on the other side and makes it the
        parent of the next span. HTTP and messaging instrumentation calls both for you. The SDK’s
        default, <code>OTEL_PROPAGATORS=tracecontext,baggage</code>, uses the W3C headers below.
      </p>
      <p>
        This is the header <code>frontend</code> sends to <code>checkout</code> in the example:
      </p>
      <pre className="code">
        <code>traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01</code>
      </pre>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Value</th>
              <th scope="col">Meaning</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">
                <a href={`${TRACE_CONTEXT}/#version`}>version</a>
              </th>
              <td>
                <code>00</code>
              </td>
              <td>The only version so far.</td>
            </tr>
            <tr>
              <th scope="row">
                <a href={`${TRACE_CONTEXT}/#trace-id`}>trace-id</a>
              </th>
              <td>
                <code>4bf92f35…0e4736</code>
              </td>
              <td>
                16 bytes as 32 hex digits. The same in every span of the trace. All zeros is
                invalid.
              </td>
            </tr>
            <tr>
              <th scope="row">
                <a href={`${TRACE_CONTEXT}/#parent-id`}>parent-id</a>
              </th>
              <td>
                <code>53995c3f42cd8ad8</code>
              </td>
              <td>
                8 bytes. The span ID of the sender’s current span, here <code>frontend</code>’s
                client span. It becomes the parent of <code>checkout</code>’s server span.
              </td>
            </tr>
            <tr>
              <th scope="row">
                <a href={`${TRACE_CONTEXT}/#trace-flags`}>trace-flags</a>
              </th>
              <td>
                <code>01</code>
              </td>
              <td>
                Bit 0 is the sampled flag: the sender may have recorded this trace. Section 6 covers
                what the receiver does with it.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        The receiver does not reuse the parent-id for its own span. <code>checkout</code> creates a
        new span ID for its server span and records <code>53995c3f42cd8ad8</code> as the parent.
        When <code>checkout</code> calls the next service, it sends its own current span ID as the
        parent-id. Each hop changes only that field.{" "}
        <a href="https://www.w3.org/TR/trace-context-2/">Trace Context Level 2</a>, still a draft,
        adds a second flag bit that says the trace ID is random.
      </p>
      <p>
        <a href={`${TRACE_CONTEXT}/#tracestate-header`}>
          <code>tracestate</code>
        </a>{" "}
        carries up to 32 vendor-specific entries alongside <code>traceparent</code>, such as{" "}
        <code>tracestate: rojo=00f067aa0ba902b7</code>. Systems pass on entries they do not
        understand. OpenTelemetry’s probability sampler (section 6) stores its sampling threshold
        there under the key <code>ot</code>.
      </p>
      <p>
        <a href="https://www.w3.org/TR/baggage/">
          <code>baggage</code>
        </a>{" "}
        is a separate header for your own key-value pairs, for example{" "}
        <code>baggage: tenant.id=acme</code>. It travels to every downstream service but is not
        copied onto spans unless you add code or a baggage span processor that does it. Every
        service you call can read it, third parties included, so keep secrets out.
      </p>

      <h2>Queues</h2>
      <p>
        A message is a carrier like an HTTP request. The producer injects <code>traceparent</code>{" "}
        into the message headers; the consumer has to extract it when it processes the message.
        Messaging instrumentation does both if your client library has it. Otherwise the consumer
        starts a fresh trace and nobody notices until they look for <code>email</code>’s spans under
        the checkout.
      </p>
      <p className="note">
        In this example <code>process orders</code> is a child of <code>send orders</code>. The{" "}
        <a href="https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/#trace-structure">
          messaging conventions
        </a>{" "}
        allow that for single messages, but their default is a span link to the message’s context
        instead, because a consumer that handles a batch can only have one parent. With a link,{" "}
        <code>email</code>’s span starts a new trace and carries the producer’s trace and span ID as
        a link. Both need the extracted context. The rest of this page uses the parent model, so a
        working queue keeps one trace ID end to end.
      </p>

      <h2>Break the three boundaries</h2>
      <p>
        Each switch removes context in the request. Without a propagator, <code>checkout</code> can
        neither read the incoming header nor write one into the message, so that switch breaks two
        boundaries. Watch the trace IDs in the waterfall and the table of what crossed each
        boundary.
      </p>
      <TraceBuilder controls={["noPropagator", "threadPool", "queue"]} showCrossings />
      <p>
        A lost context does not lose spans. Each piece is exported and arrives, but under a new
        trace ID, as a separate trace with its own root. In a backend it looks like several short
        traces instead of one long one. That is the usual symptom of broken propagation.
      </p>
      <p>
        The fixes match the three switches. Register the same propagators in every service; while
        migrating from Zipkin, <code>OTEL_PROPAGATORS=tracecontext,baggage,b3multi</code> reads and
        writes both. Wrap executors. Extract context in every consumer.
      </p>
    </>
  );
}
