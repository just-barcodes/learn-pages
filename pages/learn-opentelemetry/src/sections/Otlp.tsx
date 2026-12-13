import type { ReactNode } from "react";

const OTLP = "https://opentelemetry.io/docs/specs/otlp";
const SEMCONV = "https://opentelemetry.io/docs/specs/semconv";
const PROTO =
  "https://github.com/open-telemetry/opentelemetry-proto/blob/v1.12.0/opentelemetry/proto";

/** One OTLP attribute in JSON, over two lines; indent is the column the first line starts at. */
const attr = (key: string, value: string, indent: number, type = "stringValue") =>
  `{ "key": "${key}",\n${" ".repeat(indent + 2)}"value": { "${type}": "${value}" } }`;

/** checkout's export for the example request, split into annotated parts. */
const PARTS: { code: string; note: ReactNode }[] = [
  {
    code: `POST /v1/traces HTTP/1.1
Host: collector:4318
Content-Type: application/json`,
    note: (
      <>
        <a href={`${OTLP}/#otlphttp`}>OTLP/HTTP</a>: a POST to <code>/v1/traces</code> on port 4318.
        It is shown in the JSON encoding so you can read it. The Python exporter from section 3
        sends the same message as binary protobuf (<code>application/x-protobuf</code>) over HTTP,
        the specification’s default for exporters. Some SDKs default to gRPC on port 4317 instead.
      </>
    ),
  },
  {
    code: `{
  "resourceSpans": [{
    "resource": {
      "attributes": [
        ${attr("service.name", "checkout", 8)},
        ${attr("service.version", "2.4.1", 8)},
        ${attr("deployment.environment.name", "production", 8)},
        ${attr("telemetry.sdk.language", "python", 8)},
        ${attr("telemetry.sdk.name", "opentelemetry", 8)}
      ]
    },`,
    note: (
      <>
        <strong>Resource</strong>: what produced the data. The SDK sets it once, from{" "}
        <code>OTEL_SERVICE_NAME</code>, <code>OTEL_RESOURCE_ATTRIBUTES</code> and resource detectors
        (code that reads process, host and cloud facts), and sends it once per batch, not per span.
        Process, host and deployment facts belong here.
      </>
    ),
  },
  {
    code: `    "scopeSpans": [{
      "scope": {
        "name": "opentelemetry.instrumentation.flask"
      },
      "spans": [{`,
    note: (
      <>
        <strong>Scope</strong>: which instrumentation made the spans below, the name passed when
        getting the tracer. Here the Flask instrumentation made the server span. The application’s
        own tracer gets its own scope further down.
      </>
    ),
  },
  {
    code: `        "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
        "spanId": "b7ad6b7169203331",
        "parentSpanId": "53995c3f42cd8ad8",
        "flags": 769,`,
    note: (
      <>
        IDs are <a href={`${OTLP}/#json-protobuf-encoding`}>hex strings in JSON</a>, bytes in
        protobuf. <code>parentSpanId</code> is the parent-id from the incoming{" "}
        <code>traceparent</code>. <code>flags</code> 769 is hex 301:{" "}
        <a href={`${PROTO}/trace/v1/trace.proto#L363`}>the sampled flag and two bits</a> saying the
        parent is known to be remote: it came from another process. Older SDKs leave this field out.
      </>
    ),
  },
  {
    code: `        "name": "POST /checkout",
        "kind": 2,
        "startTimeUnixNano": "1797156000012000000",
        "endTimeUnixNano": "1797156000165000000",`,
    note: (
      <>
        <code>kind</code> is a number in OTLP JSON: 1 internal, 2 server, 3 client, 4 producer, 5
        consumer. Times are nanoseconds since 1970, written as strings because they are 64-bit
        integers. Each host’s clock sets its own spans’ times.
      </>
    ),
  },
  {
    code: `        "attributes": [
          ${attr("http.request.method", "POST", 10)},
          ${attr("url.path", "/checkout", 10)},
          ${attr("http.route", "/checkout", 10)},
          ${attr("http.response.status_code", "200", 10, "intValue")}
        ],`,
    note: (
      <>
        <strong>Span attributes</strong>: facts about this one operation. The keys come from the{" "}
        <a href={`${SEMCONV}/http/http-spans/`}>HTTP semantic conventions</a>, so any backend knows
        which attribute is the status code. 64-bit integers are strings here too.
      </>
    ),
  },
  {
    code: `        "status": {}
      }]
    },`,
    note: (
      <>
        <strong>Status</strong> unset, the default. HTTP server instrumentation sets{" "}
        <code>ERROR</code> (code 2) for a 5xx response. <code>OK</code> (1) is set only by the
        application, to mark the operation as checked and successful.
      </>
    ),
  },
  {
    code: `    {
      "scope": { "name": "shop.checkout" },
      "spans": [{
        "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
        "spanId": "3a1f9c0e5d7b2468",
        "parentSpanId": "b7ad6b7169203331",
        "flags": 257,
        "name": "charge card",
        "kind": 1,
        "startTimeUnixNano": "1797156000020000000",
        "endTimeUnixNano": "1797156000110000000",
        "events": [{
          "timeUnixNano": "1797156000060000000",
          "name": "payment.retry",
          "attributes": [
            ${attr("app.attempt", "2", 12, "intValue")}
          ]
        }],
        "status": {}
      },`,
    note: (
      <>
        <strong>Events</strong> are timestamped records inside a span; a recorded exception is an
        event named <code>exception</code>. <strong>Links</strong> point at spans in other traces,
        for example the messages a batch consumer processes. This span has none, and JSON leaves
        empty fields out. Flags 257 (hex 101): sampled, parent known to be local (in this process).
      </>
    ),
  },
  {
    code: `      {
        "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
        "spanId": "c4e2a81f09b3d756",
        "parentSpanId": "b7ad6b7169203331",
        "flags": 257,
        "name": "send orders",
        "kind": 4,
        "startTimeUnixNano": "1797156000115000000",
        "endTimeUnixNano": "1797156000130000000",
        "attributes": [
          ${attr("messaging.system.name", "rabbitmq", 10)},
          ${attr("messaging.destination.name", "orders", 10)},
          ${attr("messaging.operation.type", "send", 10)}
        ]
      }]
    }]
  }]
}`,
    note: (
      <>
        A producer span with{" "}
        <a href={`${SEMCONV}/messaging/messaging-spans/`}>messaging conventions</a>. Its span ID
        goes into the message’s <code>traceparent</code>. <code>frontend</code>’s and{" "}
        <code>email</code>’s spans are not here: they arrive in their own exports.
      </>
    ),
  },
];

export function Otlp() {
  return (
    <>
      <p className="before-note">
        Before: Zipkin JSON or Thrift, Jaeger Thrift, and private vendor formats, each read by one
        kind of backend.
      </p>
      <p>
        <a href={`${OTLP}/`}>OTLP</a> is a set of{" "}
        <a href="https://github.com/open-telemetry/opentelemetry-proto">protobuf messages</a> plus
        two transports: gRPC, and HTTP with a binary or JSON body. Traces, metrics and logs share
        the envelope: resource, then scope, then the records. Below is <code>checkout</code>’s
        export for the example: its three spans in one HTTP request, grouped by resource and scope.
      </p>

      <ol className="annotated" aria-label="checkout’s OTLP export, annotated">
        {PARTS.map((part, i) => (
          <li key={i}>
            <pre className="annotated__code">
              <code>{part.code}</code>
            </pre>
            <p className="annotated__note">{part.note}</p>
          </li>
        ))}
      </ol>

      <h2>Links</h2>
      <p>
        A span has one parent but any number of links. A link names a span, usually in another
        trace, that this span relates to. Under the messaging conventions’ default model,{" "}
        <code>email</code>’s <code>process orders</code> span would start its own trace and carry a
        link to the producer span instead of a parent:
      </p>
      <pre className="code">
        <code>{`"links": [{
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "spanId": "c4e2a81f09b3d756"
}]`}</code>
      </pre>
      <p>
        Backends that support links let you jump from one trace to the other; they do not draw the
        two as one waterfall.
      </p>

      <h2>Resource or span attribute?</h2>
      <p>
        Ask whether the value changes between operations of the same process. The service name,
        version, environment, host and pod do not: they go on the resource and are sent once per
        batch. The HTTP method, route, status code, queue name and order ID do: they go on the span.
      </p>

      <h2>Why service.name matters</h2>
      <p>
        <a href={`${SEMCONV}/resource/service/`}>
          <code>service.name</code>
        </a>{" "}
        is the key every backend uses to group spans, metrics and logs into a service. Rename it in
        one deploy and every backend shows two services: the old name with history up to the deploy,
        the new name from then on. Dashboards, alerts and service maps built on the old name stop
        matching. If nothing sets it, SDKs fall back to <code>unknown_service</code> plus the
        executable name, such as <code>unknown_service:java</code>.
      </p>

      <h2>Semantic conventions</h2>
      <p>
        OTLP defines the shape, and the <a href={`${SEMCONV}/`}>semantic conventions</a> define the
        names: <code>http.response.status_code</code> rather than <code>status</code>,{" "}
        <code>status_code</code> or <code>http.status</code>. Each convention has a stability level.
        HTTP is stable; messaging is still in development, and its names change between releases (
        <code>messaging.system</code> became <code>messaging.system.name</code>). When an
        instrumentation library moves to newer conventions, attribute names in your data change, and
        so do queries that use them. HTTP instrumentation that made such a move offered{" "}
        <code>OTEL_SEMCONV_STABILITY_OPT_IN=http/dup</code> to emit old and new names during the
        switch.
      </p>

      <h2>Why any OTLP backend can read it</h2>
      <p>
        Nothing in the payload names a vendor. <a href="https://www.jaegertracing.io/">Jaeger</a>{" "}
        and <a href="https://grafana.com/docs/tempo/latest/">Grafana Tempo</a> accept OTLP directly,
        and commercial backends offer an OTLP endpoint that takes an API key in a header, set with{" "}
        <code>OTEL_EXPORTER_OTLP_HEADERS</code>. Moving from one to another is a change to the
        endpoint and headers, or to the Collector’s exporters, not to the code.
      </p>
    </>
  );
}
