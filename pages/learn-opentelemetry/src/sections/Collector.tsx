import { CollectorPlayground } from "../collector/CollectorPlayground";

const COLLECTOR_DOCS = "https://opentelemetry.io/docs/collector";
const CORE = "https://github.com/open-telemetry/opentelemetry-collector/tree/v0.167.0";
const CONTRIB = "https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/v0.167.0";

export function Collector() {
  return (
    <>
      <p className="before-note">
        Before: each agent sent straight to its vendor. Sending to two backends meant running two
        agents.
      </p>
      <p>
        The <a href={`${COLLECTOR_DOCS}/`}>Collector</a> is a separate program, written in Go, that
        receives telemetry, processes it and exports it. It speaks OTLP on both sides, and can also
        receive and send other formats, such as Zipkin, Jaeger or Prometheus. Applications send to
        it as if it were the backend.
      </p>

      <h2>Pipelines</h2>
      <p>
        A <a href={`${COLLECTOR_DOCS}/configuration/`}>configuration</a> defines components by type
        and an optional name after a slash (<code>attributes/drop-password</code>), then wires them
        into pipelines under <code>service.pipelines</code>, one or more per signal. A component
        that is defined but not listed in a pipeline does nothing.
      </p>
      <ul>
        <li>
          <strong>Receivers</strong> take data in: <code>otlp</code> listens on 4317 and 4318, and{" "}
          <code>prometheus</code> pulls data by scraping targets.
        </li>
        <li>
          <strong>Processors</strong> run in the order listed. Each sees only what the previous one
          passed on.
        </li>
        <li>
          <strong>Exporters</strong> send data on. With several exporters in one pipeline, each gets
          the same data. To treat two backends differently, define two pipelines.
        </li>
      </ul>
      <p>
        Batching moved in 2026. The <code>batch</code> processor, which most guides still show, has
        been <a href={`${CORE}/processor/batchprocessor`}>deprecated since November 2026</a>.
        Exporters now batch on their own: set <code>batch: {"{}"}</code> under{" "}
        <code>sending_queue</code>, as the YAML below does. The OTLP exporters are now called{" "}
        <code>otlp_grpc</code> and <code>otlp_http</code>; the old names <code>otlp</code> and{" "}
        <code>otlphttp</code> still work as aliases.
      </p>

      <h2>Build a pipeline</h2>
      <p>
        The goal: drop the <code>app.password</code> attribute that one service records by mistake,
        keep every trace with an error but only 10% of the others, and send the result to two
        backends. Add processors, reorder them and pick exporters. The YAML shows the pipeline you
        would deploy; endpoints are placeholders and credentials are left out.
      </p>
      <CollectorPlayground />
      <p>
        Order matters even when the result does not change. With the attributes processor after{" "}
        <code>tail_sampling</code>, it processes 35 spans instead of 140: the same output for a
        quarter of the work. Deleting first would matter only if a sampling policy read the
        password. <code>memory_limiter</code> goes first so it can refuse data before anything else
        spends memory on it.
      </p>
      <p className="note">
        <code>tail_sampling</code> is in the contrib and Kubernetes distributions, not in the core
        one. The <a href={`${COLLECTOR_DOCS}/distributions/`}>distributions</a> differ only in which
        components they include; the builder <code>ocb</code> makes one with exactly the components
        you list.{" "}
        <a href={`${CONTRIB}/processor/redactionprocessor`}>
          <code>redaction</code>
        </a>{" "}
        is the stricter alternative to deleting known keys: it removes every attribute not on an
        allow list and masks values that match patterns.
      </p>

      <h2>When you need one</h2>
      <p>
        Without a Collector, each SDK exports straight to the backend, batching and retrying on its
        own. That is enough for a few services and one backend. A Collector is worth adding when you
        need one of these:
      </p>
      <ul>
        <li>Tail sampling, which needs all spans of a trace in one place.</li>
        <li>Redaction or renaming in one place instead of in every service.</li>
        <li>Several backends, or switching backends without redeploying applications.</li>
        <li>
          Keeping backend credentials, retries and buffering out of the applications, so a slow
          backend does not fill their queues.
        </li>
        <li>Other sources converted to OTLP: Prometheus targets, log files, host metrics.</li>
        <li>
          Kubernetes metadata added to every span with <code>k8s_attributes</code>.
        </li>
      </ul>

      <h2>Agent and gateway</h2>
      <p>
        An <a href={`${COLLECTOR_DOCS}/deploy/agent/`}>agent</a> Collector runs next to the
        applications, one per host or as a sidecar. Applications send to <code>localhost</code>; the
        agent adds host metadata and takes the data off their hands quickly. A{" "}
        <a href={`${COLLECTOR_DOCS}/deploy/gateway/`}>gateway</a> is a central pool of Collectors
        behind a load balancer. It holds the backend credentials, fans out, and runs tail sampling
        (with a trace-ID-aware first tier). Many setups use both: agents forward to the gateway.
      </p>
      <p>
        On Kubernetes the agent is a DaemonSet and the gateway a Deployment. The{" "}
        <a href="https://opentelemetry.io/docs/platforms/kubernetes/operator/">
          OpenTelemetry Operator
        </a>{" "}
        manages both from an <code>OpenTelemetryCollector</code> resource with a mode such as{" "}
        <code>daemonset</code>, <code>deployment</code> or <code>sidecar</code>. Through an{" "}
        <code>Instrumentation</code> resource it also injects zero-code instrumentation into pods
        annotated with, for example,{" "}
        <code>instrumentation.opentelemetry.io/inject-java: "true"</code>.
      </p>
    </>
  );
}
