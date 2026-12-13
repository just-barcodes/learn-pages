const SPEC = "https://opentelemetry.io/docs/specs/otel";

export function Missing() {
  return (
    <>
      <p>
        Spans from <code>frontend</code> show up. Spans from <code>checkout</code> do not, and its
        logs show no errors. Most of the failures on this page are silent by design: the API is a
        no-op without an SDK, dropped spans are not errors, and the SDK reports export failures
        through its own internal logger, which many applications never wire up. So check in order,
        from the service outwards. Each check rules out a whole stage of the pipeline.
      </p>

      <ol className="checklist">
        <li>
          <h2>
            Is an SDK running in <code>checkout</code>?
          </h2>
          <p>
            Instrumented libraries calling the API produce nothing until the application registers
            an SDK (section 3). Check that the agent is attached or the setup code runs, and that{" "}
            <code>OTEL_SDK_DISABLED</code> is not <code>true</code>. The fastest proof is a console
            exporter (<code>OTEL_TRACES_EXPORTER=console</code>, where the SDK supports it) or{" "}
            <a href={`${SPEC}/configuration/sdk-environment-variables/#general-sdk-configuration`}>
              <code>OTEL_LOG_LEVEL=debug</code>
            </a>
            . If spans print, the SDK works and the problem is further out.
          </p>
        </li>
        <li>
          <h2>Are you looking for the right name?</h2>
          <p>
            Search the backend for <code>unknown_service</code>. A service without{" "}
            <code>service.name</code> exports under that name, and a renamed one under its new name
            (section 5).
          </p>
        </li>
        <li>
          <h2>Does the export reach the endpoint?</h2>
          <p>
            Port and protocol must match: gRPC goes to 4317, HTTP to 4318. An HTTP exporter pointed
            at 4317, or a gRPC one at 4318, fails on every export.{" "}
            <a href={`${SPEC}/protocol/exporter/#endpoint-urls-for-otlphttp`}>
              <code>OTEL_EXPORTER_OTLP_ENDPOINT</code>
            </a>{" "}
            gets <code>/v1/traces</code> appended for HTTP;{" "}
            <code>OTEL_EXPORTER_OTLP_TRACES_ENDPOINT</code> is used exactly as given. Inside a
            container, <code>localhost</code> is the container itself, not the node’s Collector. On
            the Collector side, its own metrics show whether spans arrive and leave:{" "}
            <code>otelcol_receiver_accepted_spans</code>,{" "}
            <code>otelcol_receiver_refused_spans</code>, <code>otelcol_exporter_sent_spans</code>,{" "}
            <code>otelcol_exporter_send_failed_spans</code>.
          </p>
        </li>
        <li>
          <h2>Were they sampled out?</h2>
          <p>
            If <code>frontend</code>’s spans of the same trace arrived, <code>frontend</code>{" "}
            sampled it and sent <code>01</code>, so <code>checkout</code>’s parent-based sampler
            records too. Look at what else decides: a sampler in <code>checkout</code> that is not
            parent-based (a plain ratio sampler drops on its own), or a <code>tail_sampling</code>{" "}
            policy in the Collector that filters by service or attribute. For traces that{" "}
            <code>frontend</code> did not sample, missing <code>checkout</code> spans are expected
            (section 6).
          </p>
        </li>
        <li>
          <h2>Are they there under another trace?</h2>
          <p>
            Search by <code>service.name</code> alone, not by <code>frontend</code>’s trace ID. If{" "}
            <code>checkout</code>’s spans exist as separate short traces, context was lost on the
            way in (section 4): compare <code>OTEL_PROPAGATORS</code> on both sides, check that no
            proxy or gateway strips <code>traceparent</code>, and look for thread pools and queues
            in the path.
          </p>
        </li>
        <li>
          <h2>Did the process drop them?</h2>
          <p>
            Bursts past the batch processor’s queue of 2,048 drop spans while the exporter is slow.
            A process that exits without calling shutdown loses what is still queued: short jobs,
            serverless functions and crashes show only their first spans, or none (section 3).
          </p>
        </li>
      </ol>
    </>
  );
}
