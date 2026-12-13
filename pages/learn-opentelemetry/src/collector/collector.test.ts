import { describe, expect, it } from "vitest";
import {
  defaultCollector,
  move,
  runCollector,
  spanCount,
  toYaml,
  type CollectorConfig,
} from "./collector";

const run = (change: Partial<CollectorConfig>) => runCollector({ ...defaultCollector, ...change });
const last = (r: ReturnType<typeof runCollector>) => r.stages[r.stages.length - 1].requests;

describe("runCollector", () => {
  it("keeps each stage's requests as they left that stage", () => {
    const r = run({ processors: ["memory_limiter", "attributes/drop-password"] });
    expect(r.stages.map((s) => s.name)).toEqual([
      "otlp receiver",
      "memory_limiter",
      "attributes/drop-password",
    ]);
    expect(r.stages[1].requests.every((x) => x.hasPassword)).toBe(true);
    expect(r.stages[2].requests.some((x) => x.hasPassword)).toBe(false);
  });

  it("passes all 20 requests, password included, without a sampling or attributes processor", () => {
    const r = run({});
    expect(r.exported).toHaveLength(1);
    expect(spanCount(r.exported[0].requests)).toBe(140);
    expect(r.exported[0].requests.every((x) => x.hasPassword)).toBe(true);
  });

  it("keeps the three errors plus 10% of the rest", () => {
    const kept = last(run({ processors: ["memory_limiter", "tail_sampling"] }));
    expect(kept.map((x) => x.index)).toEqual([0, 3, 4, 11, 17]);
    expect(kept.filter((x) => x.failed)).toHaveLength(3);
  });

  it("counts an error that is also in the sample only once", () => {
    const kept = last(run({ processors: ["tail_sampling"], samplePercent: 50 }));
    expect(kept).toHaveLength(12);
  });

  it("drops the error traces too when the error policy is off", () => {
    const kept = last(run({ processors: ["tail_sampling"], keepErrors: false }));
    expect(kept.some((x) => x.failed)).toBe(false);
    expect(kept).toHaveLength(2);
  });

  it("sends the same data to every exporter of the pipeline", () => {
    const r = run({
      processors: ["memory_limiter", "attributes/drop-password", "tail_sampling"],
      exporters: ["otlp_grpc/tempo", "otlp_http/vendor"],
    });
    expect(r.exported.map((e) => e.requests.length)).toEqual([5, 5]);
    expect(r.exported.flatMap((e) => e.requests).some((x) => x.hasPassword)).toBe(false);
  });

  it("shows that a processor after tail_sampling handles fewer spans", () => {
    const before = run({ processors: ["attributes/drop-password", "tail_sampling"] });
    const after = run({ processors: ["tail_sampling", "attributes/drop-password"] });
    expect(spanCount(before.stages[0].requests)).toBe(140);
    expect(spanCount(after.stages[1].requests)).toBe(35);
    expect(last(before)).toEqual(last(after));
  });

  it("refuses to start without an exporter", () => {
    const r = run({ exporters: [] });
    expect(r.startupErrors).toHaveLength(1);
    expect(r.exported).toEqual([]);
  });

  it("gives no advice for the default pipeline", () => {
    expect(run({}).notes).toEqual([]);
  });

  it("advises putting memory_limiter first", () => {
    const r = run({ processors: ["tail_sampling", "memory_limiter"] });
    expect(r.notes).toEqual([expect.stringMatching(/not first/)]);
  });

  it("warns about memory without memory_limiter", () => {
    expect(run({ processors: [] }).notes).toEqual([expect.stringMatching(/out of memory/)]);
  });
});

describe("toYaml", () => {
  it("writes the memory_limiter and drop-password processors and the gRPC exporter's TLS", () => {
    const yaml = toYaml({
      ...defaultCollector,
      processors: ["memory_limiter", "attributes/drop-password"],
      exporters: ["otlp_grpc/tempo"],
    });
    expect(yaml).toContain("    limit_percentage: 80\n");
    expect(yaml).toContain("      - key: app.password\n        action: delete\n");
    expect(yaml).toContain("    tls:\n      insecure: true\n");
  });

  it("lists the pipeline in the chosen order", () => {
    const yaml = toYaml({ ...defaultCollector, processors: ["tail_sampling", "memory_limiter"] });
    expect(yaml).toContain("      processors: [tail_sampling, memory_limiter]");
  });

  it("writes the tail_sampling policies with the chosen share", () => {
    const yaml = toYaml({ ...defaultCollector, processors: ["tail_sampling"], samplePercent: 50 });
    expect(yaml).toContain("          status_codes: [ERROR]");
    expect(yaml).toContain("          sampling_percentage: 50");
  });

  it("batches in each exporter's sending queue", () => {
    const yaml = toYaml({
      ...defaultCollector,
      exporters: ["otlp_grpc/tempo", "otlp_http/vendor"],
    });
    expect(yaml).toContain("    endpoint: https://otlp.example.com");
    expect(yaml.match(/ {6}batch: \{\}/g)).toHaveLength(2);
  });

  it("writes empty lists for an empty pipeline", () => {
    const yaml = toYaml({ ...defaultCollector, processors: [], exporters: [] });
    expect(yaml).not.toContain("\nprocessors:");
    expect(yaml).not.toContain("\nexporters:");
    expect(yaml).toContain("      processors: []");
    expect(yaml).toContain("      exporters: []");
  });

  it("leaves out the error policy when it is off", () => {
    const yaml = toYaml({ ...defaultCollector, processors: ["tail_sampling"], keepErrors: false });
    expect(yaml).not.toContain("status_code");
  });
});

describe("move", () => {
  const order = ["memory_limiter", "attributes/drop-password", "tail_sampling"] as const;

  it("swaps a processor with its neighbour", () => {
    expect(move([...order], "tail_sampling", -1)).toEqual([
      "memory_limiter",
      "tail_sampling",
      "attributes/drop-password",
    ]);
    expect(move([...order], "memory_limiter", 1)).toEqual([
      "attributes/drop-password",
      "memory_limiter",
      "tail_sampling",
    ]);
  });

  it.each([
    ["memory_limiter", -1],
    ["tail_sampling", 1],
  ] as const)("leaves the order alone when %s moves past the end", (name, by) => {
    expect(move([...order], name, by)).toEqual(order);
  });
});
