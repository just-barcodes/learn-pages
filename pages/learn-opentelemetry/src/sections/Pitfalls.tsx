import type { ReactNode } from "react";

const DOCS = "https://opentelemetry.io/docs";
const SPEC = "https://opentelemetry.io/docs/specs/otel";

const PITFALLS: { claim: string; correction: ReactNode }[] = [
  {
    claim: "OpenTelemetry stores and shows my traces.",
    correction: (
      <>
        It defines how telemetry is produced and transported: API, SDK, OTLP, Collector.{" "}
        <a href={`${DOCS}/what-is-opentelemetry/`}>It is not a backend</a>: storage, queries and
        dashboards come from a backend such as Jaeger, Tempo or a commercial product.
      </>
    ),
  },
  {
    claim: "Calling the API records something.",
    correction: (
      <>
        Only with an SDK registered.{" "}
        <a href={`${SPEC}/trace/api/#behavior-of-the-api-in-the-absence-of-an-installed-sdk`}>
          Without one
        </a>{" "}
        every call is silently a no-op. Libraries depend on the API so that the application decides.
      </>
    ),
  },
  {
    claim: "Context follows the request by itself.",
    correction: (
      <>
        It follows only the paths{" "}
        <a href={`${DOCS}/concepts/context-propagation/`}>instrumentation</a> knows: instrumented
        HTTP clients and servers, instrumented messaging clients, wrapped executors. Your own thread
        hand-offs, queues and callbacks need explicit propagation.
      </>
    ),
  },
  {
    claim: "You need the Collector and zero-code instrumentation.",
    correction: (
      <>
        Both are optional. An SDK can export straight to any OTLP backend, and manual spans work
        without an agent. The{" "}
        <a href={`${DOCS}/collector/#when-to-use-a-collector`}>Collector docs</a> still recommend
        one in general, and OpenTelemetry’s tail sampling and central processing run in it.
      </>
    ),
  },
  {
    claim: "The backend does the sampling, so every span is sent.",
    correction: (
      <>
        <a href={`${DOCS}/concepts/sampling/`}>Head sampling</a> happens in the SDK when a span
        starts, and <a href={`${SPEC}/trace/sdk/#parentbased`}>parent-based samplers</a> downstream
        follow that decision. Tail sampling happens in a Collector. What is left is sent; some
        vendors sample again on ingest.
      </>
    ),
  },
  {
    claim: "A trace is one object sent to the backend.",
    correction: (
      <>
        Every service exports its own spans, at its own time. A trace is{" "}
        <a href={`${SPEC}/overview/#traces`}>defined only by its spans</a>, and the backend joins
        them by trace ID. A trace can be incomplete because one service’s export failed, and its
        timings can look odd because each host’s clock stamps its own spans.
      </>
    ),
  },
  {
    claim: "Baggage shows up on my spans.",
    correction: (
      <>
        <a href={`${DOCS}/concepts/signals/baggage/`}>Baggage</a> travels in its own header and
        stays out of spans unless code or a baggage span processor copies it. It also reaches every
        downstream service, including external ones.
      </>
    ),
  },
  {
    claim: "Attribute names are cosmetic.",
    correction: (
      <>
        Backends group by{" "}
        <a href="https://opentelemetry.io/docs/specs/semconv/resource/service/">
          <code>service.name</code>
        </a>
        , and queries and dashboards filter on semantic-convention names. Renaming either splits
        history and breaks queries.
      </>
    ),
  },
];

export function Pitfalls() {
  return (
    <>
      <p>
        Common beliefs about OpenTelemetry that lead to wrong designs or long debugging sessions.
      </p>
      <dl className="pitfalls">
        {PITFALLS.map((p) => (
          <div key={p.claim}>
            <dt>{p.claim}</dt>
            <dd>{p.correction}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
