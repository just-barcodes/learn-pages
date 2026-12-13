import { PipelineInspector } from "../sdk/PipelineInspector";

const SPEC = "https://opentelemetry.io/docs/specs/otel";

export function Sdk() {
  return (
    <>
      <p className="before-note">
        Before: a vendor agent was API and implementation in one. Replacing the backend meant
        replacing both, in every service.
      </p>
      <p>
        OpenTelemetry splits the two. Libraries depend only on the API, a small package with no
        behaviour of its own. The application, and only the application, installs an SDK and
        registers it. Here are both halves in Python, the language <code>checkout</code> is written
        in.
      </p>
      <pre className="code">
        <code>{`# Library code. Depends on opentelemetry-api only.
from opentelemetry import trace

tracer = trace.get_tracer("shop.checkout")

def charge_card(order):
    with tracer.start_as_current_span("charge card") as span:
        span.set_attribute("app.order.id", order.id)
        return payments.charge(order)`}</code>
      </pre>
      <pre className="code">
        <code>{`# Application startup. Adds opentelemetry-sdk and an exporter package.
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter

provider = TracerProvider()  # resource from OTEL_SERVICE_NAME, OTEL_RESOURCE_ATTRIBUTES
provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
trace.set_tracer_provider(provider)`}</code>
      </pre>

      <h2>What happens when the span starts and ends</h2>
      <ol className="steps">
        <li>
          <code>get_tracer</code> asks the global <strong>tracer provider</strong> for a tracer. Its
          name, <code>shop.checkout</code>, becomes the instrumentation scope: the export names it
          as the library that made the spans (section 5). A library often gets its tracer at import
          time, before the application has registered the SDK. The Python API then hands out a proxy
          that starts delegating once a provider is set.
        </li>
        <li>
          <code>start_as_current_span</code> looks for a parent span in the current context. With
          none, the SDK generates a random 16-byte trace ID. It always generates a random 8-byte
          span ID.
        </li>
        <li>
          The <strong>sampler</strong> decides when the span starts, before anything is recorded:{" "}
          <a href={`${SPEC}/trace/sdk/#shouldsample`}>
            <code>DROP</code>, <code>RECORD_ONLY</code> or <code>RECORD_AND_SAMPLE</code>
          </a>
          . Only <code>RECORD_AND_SAMPLE</code> sets the sampled flag in the span’s context. A
          dropped span is non-recording but still has a valid context, so the trace ID keeps
          propagating.
        </li>
        <li>
          Recording spans are passed to each <strong>span processor</strong> when they start and
          when they end. Your code adds attributes, events and a status in between.
        </li>
        <li>
          When the span ends, the batch processor queues it if its sampled flag is set, so{" "}
          <code>RECORD_ONLY</code> spans reach processors but never the <strong>exporter</strong>.
          The exporter encodes the queued spans as OTLP and sends them.
        </li>
      </ol>

      <h2>The API without an SDK</h2>
      <p>
        If nothing registers a provider, the{" "}
        <a href={`${SPEC}/trace/api/#behavior-of-the-api-in-the-absence-of-an-installed-sdk`}>
          API is a no-op
        </a>
        . Starting a span returns a non-recording span. If the current context already holds a span
        context, the API returns a span with that same context, so it still reaches child spans and
        outgoing calls. It never creates a new ID. Attributes, events and <code>end()</code> do
        nothing. Nothing is stored and nothing is sent; the cost is a few function calls per span.
      </p>
      <p>
        A library can therefore ship instrumentation without forcing anything on its users. It also
        means a forgotten SDK fails silently: no error, no spans.{" "}
        <a href={`${SPEC}/context/api-propagators/#global-propagators`}>
          Propagators default to no-op as well
        </a>
        , so without setup nothing is read from or written to headers either.
      </p>

      <h2>Batch or simple processor</h2>
      <p>
        The simple processor exports each span the moment it ends. That makes one export call per
        span: fine in a test, costly in production. The{" "}
        <a href={`${SPEC}/trace/sdk/#batching-processor`}>batch processor</a> queues ended spans and
        exports them in batches from a background thread. Its defaults:
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Setting</th>
              <th scope="col" className="num">
                Default
              </th>
              <th scope="col">Environment variable</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Queue size; beyond it, new spans are dropped</th>
              <td className="num">2048</td>
              <td>
                <code>OTEL_BSP_MAX_QUEUE_SIZE</code>
              </td>
            </tr>
            <tr>
              <th scope="row">Delay between two exports</th>
              <td className="num">5000 ms</td>
              <td>
                <code>OTEL_BSP_SCHEDULE_DELAY</code>
              </td>
            </tr>
            <tr>
              <th scope="row">Spans per export; a full batch goes out at once</th>
              <td className="num">512</td>
              <td>
                <code>OTEL_BSP_MAX_EXPORT_BATCH_SIZE</code>
              </td>
            </tr>
            <tr>
              <th scope="row">Time limit for one export</th>
              <td className="num">30000 ms</td>
              <td>
                <code>OTEL_BSP_EXPORT_TIMEOUT</code>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        This has two consequences. If a burst is bigger than the queue while the exporter is slow or
        down, new spans are dropped. And spans still waiting for the next export are lost when the
        process exits, unless the application first calls{" "}
        <a href={`${SPEC}/trace/sdk/#shutdown`}>shutdown</a> on the tracer provider, which makes the
        batch processor export what is left. Short jobs, CLI tools and serverless functions lose
        their last spans this way.
      </p>

      <h2>One service’s SDK under load</h2>
      <p>
        Follow 300 or 3,000 spans through one service. Select a stage to see what it did with them.
      </p>
      <PipelineInspector />

      <h2>Zero-code instrumentation makes the same calls</h2>
      <p>
        The <a href="https://opentelemetry.io/docs/zero-code/java/agent/">Java agent</a> runs as{" "}
        <code>java -javaagent:opentelemetry-javaagent.jar -jar checkout.jar</code>. It bundles the
        SDK, an OTLP exporter and instrumentation for many libraries, and rewrites those libraries’
        bytecode as their classes load. Configuration comes from <code>OTEL_*</code> environment
        variables. Underneath, it is the same API calls, sampler, processor and exporter.
      </p>
      <p>
        Go, which <code>email</code> is written in, has no bytecode agent. You register the SDK in{" "}
        <code>main</code>, wrap handlers and clients with instrumentation packages such as{" "}
        <a href="https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp">
          otelhttp
        </a>
        , and start your own spans from a <code>context.Context</code> you pass along:
      </p>
      <pre className="code">
        <code>{`ctx, span := otel.Tracer("shop/email").Start(ctx, "render mail")
defer span.End()`}</code>
      </pre>
      <p>
        You can use both. Manual spans and zero-code instrumentation mix in one process, because
        both go through the same global provider.
      </p>
    </>
  );
}
