const SPEC = "https://opentelemetry.io/docs/specs/otel";

export function Signals() {
  return (
    <>
      <p>
        Metrics and logs use the same split: an API that libraries call, an SDK the application
        registers, OTLP on the wire, the same resource and scope envelope, and the same Collector
        pipelines with <code>metrics</code> and <code>logs</code> in place of <code>traces</code>.
        What differs is what the SDK does between the call and the export.
      </p>

      <h2>Metrics: aggregate in the process</h2>
      <p className="before-note">
        Before: a StatsD client sent one UDP line per measurement and a daemon aggregated; a
        Prometheus client kept running totals for a server to scrape.
      </p>
      <p>
        Code gets a meter from the <code>MeterProvider</code> and records through{" "}
        <a href={`${SPEC}/metrics/api/`}>instruments</a>: <code>Counter</code> (only goes up),{" "}
        <code>UpDownCounter</code>, <code>Histogram</code> and <code>Gauge</code>, plus asynchronous
        versions whose callback the SDK calls at collection time. The SDK does not export each
        measurement. It aggregates them in memory, one series per distinct set of attributes: a sum
        for counters, bucket counts for histograms, the last value for gauges. A reader collects the
        aggregates on an interval (
        <a
          href={`${SPEC}/configuration/sdk-environment-variables/#periodic-exporting-metricreader`}
        >
          <code>OTEL_METRIC_EXPORT_INTERVAL</code>
        </a>
        , 60 seconds by default) and hands them to the exporter.
      </p>
      <p>
        Every distinct attribute set is a series that the SDK keeps in memory and the backend
        stores. Put a user ID on a counter and you get one series per user. The SDK{" "}
        <a href={`${SPEC}/metrics/sdk/#cardinality-limits`}>caps each metric</a> at 2,000 series by
        default and folds the rest into one overflow series.
      </p>
      <p>
        <a href={`${SPEC}/metrics/data-model/#temporality`}>Temporality</a> says what a sum means. A
        counter that grows by 5, 3 and 4 in three intervals exports:
      </p>
      <div className="table-wrap">
        <table className="numbers">
          <thead>
            <tr>
              <th scope="col">Interval</th>
              <th scope="col">Added</th>
              <th scope="col">Cumulative</th>
              <th scope="col">Delta</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">1</th>
              <td>5</td>
              <td>5</td>
              <td>5</td>
            </tr>
            <tr>
              <th scope="row">2</th>
              <td>3</td>
              <td>8</td>
              <td>3</td>
            </tr>
            <tr>
              <th scope="row">3</th>
              <td>4</td>
              <td>12</td>
              <td>4</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Cumulative, the OTLP exporter’s default, survives a lost export and suits Prometheus. Delta
        keeps less state in the SDK and suits backends that sum on their side. Choose what the
        backend expects with{" "}
        <a
          href={`${SPEC}/metrics/sdk_exporters/otlp/#additional-environment-variable-configuration`}
        >
          <code>OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE</code>
        </a>
        .
      </p>

      <h2>Logs: keep your logging library</h2>
      <p className="before-note">
        Before: text files, parsed by a shipper, with no trace IDs unless you put them there.
      </p>
      <p>
        The <a href={`${SPEC}/logs/`}>logs API</a> is not meant for application code. You keep
        logging with Logback, Python’s <code>logging</code> or <code>slog</code>, and a bridge, also
        called a log appender, turns each record into an OpenTelemetry log record. The SDK batches
        and exports those like spans.
      </p>
      <p>
        Because the bridge runs inside the code that logs, it can read the current context and fill
        in the trace and span IDs. That is how a backend jumps from a span to its log lines:
      </p>
      <pre className="code">
        <code>{`{
  "timeUnixNano": "1797156000061000000",
  "severityText": "WARN",
  "severityNumber": 13,
  "body": { "stringValue": "payment provider timed out, retrying" },
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "spanId": "3a1f9c0e5d7b2468",
  "flags": 1
}`}</code>
      </pre>
      <p>
        This is <code>checkout</code>’s warning during <code>charge card</code>, inside a{" "}
        <code>logRecords</code> list with the same resource and scope envelope as the spans. A
        Collector reading log files (<code>file_log</code> receiver) gets IDs only if the
        application wrote them into the line.
      </p>
    </>
  );
}
