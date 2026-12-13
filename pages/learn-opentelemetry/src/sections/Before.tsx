import { TraceBuilder } from "../trace/TraceBuilder";

export function Before() {
  return (
    <>
      <p>
        Distributed tracing, metrics libraries and log shippers all existed before OpenTelemetry.
        Each tool did its own job well, but they shared no API, header or data format.
      </p>
      <p>
        A commercial monitoring product such as New Relic, Datadog or AppDynamics shipped its own
        agent for each language. The agent instrumented common libraries, propagated context in the
        vendor’s headers (
        <a href="https://docs.datadoghq.com/tracing/trace_collection/trace_context_propagation/">
          Datadog’s
        </a>{" "}
        are <code>x-datadog-trace-id</code> and <code>x-datadog-parent-id</code>), and sent data in
        the vendor’s format to the vendor. Moving to another vendor meant replacing the agent in
        every service.
      </p>
      <p>
        In open source, <a href="https://zipkin.io/">Zipkin</a>’s libraries (Brave in Java) passed
        context in the <a href="https://github.com/openzipkin/b3-propagation">B3 headers</a>{" "}
        <code>X-B3-TraceId</code>, <code>X-B3-SpanId</code> and <code>X-B3-Sampled</code>, and
        reported spans to Zipkin. Jaeger’s client libraries used one{" "}
        <a href="https://www.jaegertracing.io/sdk-migration/#propagation-format">
          <code>uber-trace-id</code>
        </a>{" "}
        header and reported to Jaeger. Metrics went through StatsD clients, which send one UDP line
        per measurement to a daemon, or Prometheus client libraries, which serve a page for the
        Prometheus server to scrape. Logs were text files that a shipper parsed.
      </p>
      <p>
        Two projects tried to standardise the part inside the code.{" "}
        <a href="https://opentracing.io/">OpenTracing</a> defined only an API: you wrote against it
        and plugged in a tracer such as Jaeger’s. <a href="https://opencensus.io/">OpenCensus</a>,
        from Google, shipped an API and an implementation together, for traces and metrics, with
        exporters for several backends. A library author had to pick one. In 2019 the two projects{" "}
        <a href="https://www.cncf.io/blog/2019/05/21/a-brief-history-of-opentelemetry-so-far/">
          announced their merger
        </a>{" "}
        into OpenTelemetry. Both are archived now:{" "}
        <a href="https://www.cncf.io/blog/2022/01/31/cncf-archives-the-opentracing-project/">
          OpenTracing in 2022
        </a>
        ,{" "}
        <a href="https://opentelemetry.io/blog/2023/sunsetting-opencensus/">
          OpenCensus (except its Python library) in 2023
        </a>
        .
      </p>

      <h2>The same request, instrumented the old way</h2>
      <p>
        Say <code>frontend</code> is a Java service traced with Brave and reports to Zipkin, while{" "}
        <code>checkout</code> and <code>email</code> use a Jaeger client and report to Jaeger.
        Switch the setup on and compare.
      </p>
      <TraceBuilder controls={["before"]} showCrossings />
      <p>
        <code>frontend</code> sends B3 headers. The Jaeger client in <code>checkout</code> looks for{" "}
        <code>uber-trace-id</code>, finds nothing and starts a new trace. The request is now two
        traces with different IDs in two products, and nothing links them. Inside the Jaeger world
        the queue hop still works, because both sides speak the same header.
      </p>
      <p className="note">
        Simplified: Brave and the Jaeger clients could be configured to read each other’s headers.
        Teams that knew about the mismatch did that. This shows the default setup.
      </p>

      <h2>What OpenTelemetry replaced</h2>
      <div className="table-wrap">
        <table className="compare">
          <thead>
            <tr>
              <th scope="col">Piece</th>
              <th scope="col">Before</th>
              <th scope="col">With OpenTelemetry</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">API that code calls</th>
              <td>The vendor agent’s API, Brave, a Jaeger client, OpenTracing or OpenCensus</td>
              <td>One vendor-neutral API per language (section 3)</td>
            </tr>
            <tr>
              <th scope="row">Implementation</th>
              <td>Bundled with the API, or a tracer plugged into OpenTracing</td>
              <td>
                An SDK behind the API, chosen by the application, not by libraries (section 3)
              </td>
            </tr>
            <tr>
              <th scope="row">Context between services</th>
              <td>
                B3, <code>uber-trace-id</code>, vendor headers
              </td>
              <td>
                W3C <code>traceparent</code> and <code>tracestate</code>, W3C <code>baggage</code>{" "}
                (section 4)
              </td>
            </tr>
            <tr>
              <th scope="row">Data format</th>
              <td>
                Zipkin JSON or Thrift, Jaeger Thrift, private vendor formats; StatsD lines and
                Prometheus text for metrics
              </td>
              <td>OTLP for traces, metrics and logs (section 5)</td>
            </tr>
            <tr>
              <th scope="row">Attribute names</th>
              <td>Each tool’s own</td>
              <td>Semantic conventions (section 5)</td>
            </tr>
            <tr>
              <th scope="row">Export path</th>
              <td>Agent or client straight to its own backend</td>
              <td>SDK to any OTLP endpoint, optionally through a Collector (section 7)</td>
            </tr>
            <tr>
              <th scope="row">Changing backend</th>
              <td>Re-instrument and redeploy every service</td>
              <td>Change the exporter endpoint or the Collector configuration</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        What OpenTelemetry added is agreement on the pieces between the code and the backend.
        Backends still differ in storage, queries and price, but getting data to them works the same
        way for all of them.
      </p>
    </>
  );
}
