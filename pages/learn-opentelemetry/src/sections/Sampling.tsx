import { TraceBuilder } from "../trace/TraceBuilder";

const SDK = "https://opentelemetry.io/docs/specs/otel/trace/sdk";
const TAIL =
  "https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/v0.167.0/processor/tailsamplingprocessor";

export function Sampling() {
  return (
    <>
      <p className="before-note">
        Before: Zipkin’s <code>X-B3-Sampled</code> and a flag bit in <code>uber-trace-id</code> did
        this job, each inside its own ecosystem.
      </p>
      <p>
        Recording every span of every request costs CPU, network and storage. Sampling keeps a
        share. This page covers the two main places: in the SDK when a span starts (head sampling),
        and in a Collector after the trace has finished (tail sampling). A Collector can also sample
        span by span with the{" "}
        <a href="https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/v0.167.0/processor/probabilisticsamplerprocessor">
          <code>probabilistic_sampler</code>
        </a>{" "}
        processor, and some vendors sample again on ingest; the page leaves both out.
      </p>

      <h2>Head sampling in the SDK</h2>
      <p>
        The sampler runs when a span starts, before anyone knows whether the request will fail or be
        slow. The <a href={`${SDK}/#built-in-samplers`}>built-in samplers</a> are{" "}
        <code>AlwaysOn</code>, <code>AlwaysOff</code>, a ratio sampler that keeps a fraction of
        traces based on the trace ID, and <code>ParentBased</code>, which wraps another sampler. The
        default is <code>ParentBased</code> with <code>AlwaysOn</code> as its root sampler. The
        environment variable <code>OTEL_TRACES_SAMPLER</code> names them in snake case: the default
        is <code>parentbased_always_on</code>, <code>AlwaysOn</code> alone is <code>always_on</code>
        , and <code>parentbased_traceidratio</code> with <code>OTEL_TRACES_SAMPLER_ARG=0.01</code>{" "}
        keeps 1% of new traces.
      </p>
      <p>
        <a href={`${SDK}/#parentbased`}>ParentBased</a> uses its root sampler only for spans that
        start a trace. For every other span it copies the parent’s decision: sampled parent, record;
        unsampled parent, drop. So the service that starts the trace decides for everyone
        downstream. A downstream service with <code>parentbased_traceidratio</code> at{" "}
        <code>1.0</code> records every trace it starts itself; of the traces it joins, it records
        only the sampled ones.
      </p>
      <p>
        That is what the sampled flag in <code>traceparent</code> is for. <code>01</code> tells the
        receiver that the caller recorded its part, so recording yours gives a complete trace.{" "}
        <code>00</code> says the caller dropped its part. An unsampled span still propagates its
        context, so trace IDs stay consistent and logs can still carry them.
      </p>
      <p className="note">
        Spec 1.63 deprecates the <code>TraceIdRatioBased</code> sampler in favour of a{" "}
        <a href={`${SDK}/#probabilitysampler`}>ProbabilitySampler</a>, still in development, that
        decides from the random part of the trace ID in the same way in every SDK. SDKs keep the old
        one working until at least January 2027.
      </p>

      <h2>Which sampler decides</h2>
      <p>
        <code>frontend</code> samples 10% of the traces it starts. <code>checkout</code> and{" "}
        <code>email</code> run the default. Put the request outside the 10%, then give{" "}
        <code>checkout</code> a sampler that ignores the parent.
      </p>
      <TraceBuilder controls={["sampling"]} showCrossings />
      <p>
        With <code>always_on</code>, <code>checkout</code> records anyway and sends <code>01</code>{" "}
        downstream, so <code>email</code> records too. The backend gets and stores five spans, but
        the parent of <code>checkout</code>’s server span never arrives, so the trace is broken.
        Mixing samplers that ignore the parent with ones that follow it produces fragments.
      </p>

      <h2>Tail sampling in the Collector</h2>
      <p>
        Head sampling cannot keep “all failed requests”, because the failure happens after the
        decision. The Collector’s{" "}
        <a href={TAIL}>
          <code>tail_sampling</code>
        </a>{" "}
        processor waits until a trace is complete, by default 30 seconds after its first span
        arrives (<code>decision_wait</code>), then applies policies: keep errors, keep traces slower
        than a threshold, keep a percentage of all traces.
      </p>
      <p>That costs three things.</p>
      <ul>
        <li>
          The SDKs must export everything the tail sampler should consider, so the network and CPU
          cost at the source stays.
        </li>
        <li>
          The Collector holds every span of every trace in memory until the decision (
          <code>num_traces</code>, 50,000 by default).
        </li>
        <li>
          All spans of a trace must reach the same Collector instance. With several instances, a
          first tier routes by trace ID with the{" "}
          <a href="https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/v0.167.0/exporter/loadbalancingexporter">
            <code>load_balancing</code> exporter
          </a>
          .
        </li>
      </ul>
      <p>
        Head and tail sampling combine: rates multiply. With 50% at the head and a tail policy that
        keeps 10%, about 5% of ordinary traces reach the backend, and only errors that survived the
        head sampler can be kept. Section 7 builds the tail half of such a pipeline.
      </p>
    </>
  );
}
