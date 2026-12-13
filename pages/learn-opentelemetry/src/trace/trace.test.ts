import { describe, expect, it } from "vitest";
import {
  ROOT_TRACE_ID,
  buildTrace,
  crossings,
  defaultScenario,
  depthIn,
  groupTraces,
  parentMissing,
  traceparent,
  type Scenario,
} from "./trace";

const run = (change: Partial<Scenario>) => buildTrace({ ...defaultScenario, ...change });
const spanNamesByTrace = (spans: ReturnType<typeof buildTrace>) =>
  groupTraces(spans).map((g) => g.spans.map((s) => s.name));

describe("an intact request", () => {
  const spans = run({});

  it("is one trace with one root, all in one backend", () => {
    expect(groupTraces(spans).map((g) => g.backend)).toEqual(["OTLP backend"]);
    expect(spans.filter((s) => s.parentSpanId === null).map((s) => s.name)).toEqual([
      "POST /cart/checkout",
    ]);
    expect(new Set(spans.map((s) => s.traceId))).toEqual(new Set([ROOT_TRACE_ID]));
  });

  it("links each span to the span that caused it", () => {
    const byName = Object.fromEntries(spans.map((s) => [s.name + ":" + s.service, s]));
    expect(byName["POST /checkout:checkout"].parentSpanId).toBe(byName["POST:frontend"].spanId);
    expect(byName["process orders:email"].parentSpanId).toBe(byName["send orders:checkout"].spanId);
    expect(spans.some((s) => parentMissing(s, spans))).toBe(false);
  });

  it("sends the client span as parent-id in traceparent", () => {
    expect(traceparent(spans[1])).toBe("00-4bf92f3577b34da6a3ce929d0e0e4736-53995c3f42cd8ad8-01");
    expect(crossings(spans, defaultScenario)[0].carried).toEqual([
      `traceparent: ${traceparent(spans[1])}`,
    ]);
  });

  it("nests spans by parent", () => {
    const group = groupTraces(spans)[0].spans;
    expect(group.map((s) => depthIn(s, group))).toEqual([0, 1, 2, 3, 3, 4, 5]);
  });
});

describe("lost context", () => {
  it("splits email into its own trace when the consumer does not extract", () => {
    expect(spanNamesByTrace(run({ queueSkipsExtract: true }))).toEqual([
      ["POST /cart/checkout", "POST", "POST /checkout", "charge card", "send orders"],
      ["process orders", "POST"],
    ]);
  });

  it("makes the worker span a root of a new trace when the thread pool drops context", () => {
    const spans = run({ threadPoolDropsContext: true });
    expect(spans[3]).toMatchObject({ name: "charge card", parentSpanId: null, lostAt: "thread" });
    expect(spans[3].traceId).not.toBe(ROOT_TRACE_ID);
    // The rest of checkout still has context: only the worker span breaks off.
    expect(spans[4].traceId).toBe(ROOT_TRACE_ID);
  });

  it("gives each lost hop its own trace, so three faults give four traces", () => {
    const scenario = {
      ...defaultScenario,
      noPropagator: true,
      threadPoolDropsContext: true,
      queueSkipsExtract: true,
    };
    const spans = buildTrace(scenario);
    expect(new Set(spans.map((s) => s.traceId)).size).toBe(4);
    expect(crossings(spans, scenario).map((c) => c.lost)).toEqual([true, true, true]);
  });

  it("loses context at both checkout boundaries when checkout has no propagator", () => {
    const scenario = { ...defaultScenario, noPropagator: true };
    const spans = buildTrace(scenario);
    expect(spanNamesByTrace(spans)).toEqual([
      ["POST /cart/checkout", "POST"],
      ["POST /checkout", "charge card", "send orders"],
      ["process orders", "POST"],
    ]);
    const [http, thread, queue] = crossings(spans, scenario);
    expect(http.lost).toBe(true);
    expect(thread.lost).toBe(false);
    expect(queue).toMatchObject({
      carried: ["(no header: checkout has no propagator to inject one)"],
      lost: true,
    });
  });

  it("describes each intact crossing", () => {
    const [, thread, queue] = crossings(buildTrace(defaultScenario), defaultScenario);
    expect(thread).toMatchObject({ carried: ["(context captured with the task)"], lost: false });
    expect(queue.carried[0]).toMatch(/^message header traceparent: 00-/);
    expect(queue.result).toMatch(/^email extracts it/);
  });
});

describe("before OpenTelemetry", () => {
  const scenario = { ...defaultScenario, before: true };
  const spans = buildTrace(scenario);

  it("sends B3 headers that the Jaeger client does not read", () => {
    const [http, , queue] = crossings(spans, scenario);
    expect(http.carried[0]).toBe("X-B3-TraceId: 4bf92f3577b34da6a3ce929d0e0e4736");
    expect(http.lost).toBe(true);
    expect(queue.carried[0]).toMatch(/^message header uber-trace-id: /);
  });

  it("leaves two traces in two backends", () => {
    expect(groupTraces(spans).map((g) => [g.backend, g.spans.length])).toEqual([
      ["Zipkin", 2],
      ["Jaeger", 5],
    ]);
  });
});

describe("sampling", () => {
  it("records nothing downstream of an unsampled root when every service is parent-based", () => {
    const spans = run({ rootSampled: false });
    expect(groupTraces(spans)).toEqual([]);
    expect(traceparent(spans[1]).endsWith("-00")).toBe(true);
  });

  it("records checkout and email under an unsampled root when checkout uses AlwaysOn", () => {
    const spans = run({ rootSampled: false, checkoutSampler: "always_on" });
    const groups = groupTraces(spans);
    expect(groups).toHaveLength(1);
    expect(groups[0].traceId).toBe(ROOT_TRACE_ID);
    expect(groups[0].spans.map((s) => s.service)).toEqual([
      "checkout",
      "checkout",
      "checkout",
      "email",
      "email",
    ]);
    // checkout's server span points at frontend's client span, which was never exported.
    expect(parentMissing(groups[0].spans[0], spans)).toBe(true);
    expect(groups[0].spans.map((s) => depthIn(s, groups[0].spans))).toEqual([0, 1, 1, 2, 3]);
  });

  it("lets checkout start its own sampled trace when it cannot read the header", () => {
    const groups = groupTraces(run({ rootSampled: false, noPropagator: true }));
    expect(groups.map((g) => g.spans[0].service)).toEqual(["checkout", "email"]);
    expect(groups[0].spans[0]).toMatchObject({
      service: "checkout",
      parentSpanId: null,
      lostAt: "http",
    });
  });
});
