// Model of one Collector traces pipeline fed with 20 checkout requests
// (7 spans each). Three requests fail at "charge card" (status ERROR). The
// frontend server span of every request carries an attribute that must not
// leave the network: app.password, logged there by mistake.
//
// Simplified on purpose:
// - tail_sampling's probabilistic policy hashes the trace ID. Here each request
//   has a fixed position instead, so 10% keeps exactly 2 of 20.
// - memory_limiter never refuses data: the load is far below any limit.

export const REQUEST_COUNT = 20;
export const SPANS_PER_REQUEST = 7;
export const FAILING_REQUESTS = [4, 11, 17];
export const PASSWORD_KEY = "app.password";
/** Coprime with REQUEST_COUNT, so the positions shuffle 0 to REQUEST_COUNT - 1. Unrelated to SPANS_PER_REQUEST. */
const POSITION_STRIDE = 7;

export type ProcessorName = "memory_limiter" | "attributes/drop-password" | "tail_sampling";
export type ExporterName = "otlp_grpc/tempo" | "otlp_http/vendor";

export const ALL_PROCESSORS: ProcessorName[] = [
  "memory_limiter",
  "attributes/drop-password",
  "tail_sampling",
];
export const ALL_EXPORTERS: ExporterName[] = ["otlp_grpc/tempo", "otlp_http/vendor"];

export interface CollectorConfig {
  /** Processors in pipeline order. Leaving one out removes it. */
  processors: ProcessorName[];
  /** tail_sampling policy: keep every trace with a span whose status is ERROR. */
  keepErrors: boolean;
  /** tail_sampling policy: keep this percentage of traces. */
  samplePercent: 10 | 50 | 100;
  exporters: ExporterName[];
}

export const defaultCollector: CollectorConfig = {
  processors: ["memory_limiter"],
  keepErrors: true,
  samplePercent: 10,
  exporters: ["otlp_grpc/tempo"],
};

export interface CheckoutRequest {
  index: number;
  /** The request failed at "charge card" (span status ERROR). */
  failed: boolean;
  /** Position used by the probabilistic policy, 0 to REQUEST_COUNT - 1. */
  position: number;
  hasPassword: boolean;
}

export interface Stage {
  /** Component the data has just passed. */
  name: string;
  requests: CheckoutRequest[];
}

export interface CollectorResult {
  /** Errors that stop the Collector from starting. */
  startupErrors: string[];
  /** Advice that does not stop it. */
  notes: string[];
  stages: Stage[];
  /** What each exporter sends; empty when the Collector does not start. */
  exported: { name: ExporterName; requests: CheckoutRequest[] }[];
}

function initialRequests(): CheckoutRequest[] {
  return Array.from({ length: REQUEST_COUNT }, (_, index) => ({
    index,
    failed: FAILING_REQUESTS.includes(index),
    position: (index * POSITION_STRIDE) % REQUEST_COUNT,
    hasPassword: true,
  }));
}

function apply(
  name: ProcessorName,
  requests: CheckoutRequest[],
  c: CollectorConfig,
): CheckoutRequest[] {
  if (name === "attributes/drop-password")
    return requests.map((r) => ({ ...r, hasPassword: false }));
  if (name === "tail_sampling") {
    // Any policy that samples keeps the trace.
    const kept = (r: CheckoutRequest) =>
      (c.keepErrors && r.failed) || r.position < (REQUEST_COUNT * c.samplePercent) / 100;
    return requests.filter(kept);
  }
  // memory_limiter passes everything at this load.
  return requests;
}

export function runCollector(c: CollectorConfig): CollectorResult {
  const startupErrors: string[] = [];
  const notes: string[] = [];
  if (c.exporters.length === 0) {
    startupErrors.push("The traces pipeline has no exporter. The Collector refuses to start.");
  }
  if (c.processors.includes("memory_limiter") && c.processors[0] !== "memory_limiter") {
    notes.push(
      "memory_limiter is not first. It is meant to refuse data before other processors spend memory on it.",
    );
  }
  if (!c.processors.includes("memory_limiter")) {
    notes.push(
      "Without memory_limiter, a traffic spike can grow the Collector until it is killed for running out of memory.",
    );
  }

  const stages: Stage[] = [{ name: "otlp receiver", requests: initialRequests() }];
  for (const name of c.processors) {
    const previous = stages[stages.length - 1].requests;
    stages.push({ name, requests: apply(name, previous, c) });
  }
  const out = stages[stages.length - 1].requests;
  const exported =
    startupErrors.length > 0 ? [] : c.exporters.map((name) => ({ name, requests: out }));
  return { startupErrors, notes, stages, exported };
}

export const spanCount = (requests: CheckoutRequest[]) => requests.length * SPANS_PER_REQUEST;

/** The Collector configuration file for this pipeline. */
export function toYaml(c: CollectorConfig): string {
  const lines: string[] = [
    "receivers:",
    "  otlp:",
    "    protocols:",
    "      grpc:",
    "        endpoint: 0.0.0.0:4317",
    "      http:",
    "        endpoint: 0.0.0.0:4318",
  ];
  if (c.processors.length > 0) {
    lines.push("", "processors:");
    for (const name of c.processors) lines.push(...processorYaml(name, c));
  }
  if (c.exporters.length > 0) {
    lines.push("", "exporters:");
    for (const name of c.exporters) lines.push(...exporterYaml(name));
  }
  lines.push(
    "",
    "service:",
    "  pipelines:",
    "    traces:",
    "      receivers: [otlp]",
    `      processors: [${c.processors.join(", ")}]`,
    `      exporters: [${c.exporters.join(", ")}]`,
  );
  return lines.join("\n");
}

function processorYaml(name: ProcessorName, c: CollectorConfig): string[] {
  if (name === "memory_limiter") {
    return [
      "  memory_limiter:",
      "    check_interval: 1s",
      "    limit_percentage: 80",
      "    spike_limit_percentage: 20",
    ];
  }
  if (name === "attributes/drop-password") {
    return [
      "  attributes/drop-password:",
      "    actions:",
      `      - key: ${PASSWORD_KEY}`,
      "        action: delete",
    ];
  }
  const errorPolicy = c.keepErrors
    ? [
        "      - name: errors",
        "        type: status_code",
        "        status_code:",
        "          status_codes: [ERROR]",
      ]
    : [];
  return [
    "  tail_sampling:",
    "    decision_wait: 30s",
    "    policies:",
    ...errorPolicy,
    "      - name: some-of-the-rest",
    "        type: probabilistic",
    "        probabilistic:",
    `          sampling_percentage: ${c.samplePercent}`,
  ];
}

function exporterYaml(name: ExporterName): string[] {
  const endpoint =
    name === "otlp_grpc/tempo"
      ? ["    endpoint: tempo:4317", "    tls:", "      insecure: true"]
      : ["    endpoint: https://otlp.example.com"];
  return [`  ${name}:`, ...endpoint, "    sending_queue:", "      batch: {}"];
}

/** Moves a processor one place up (-1) or down (+1). */
export function move(
  processors: ProcessorName[],
  name: ProcessorName,
  by: -1 | 1,
): ProcessorName[] {
  const from = processors.indexOf(name);
  const to = from + by;
  if (from < 0 || to < 0 || to >= processors.length) return processors;
  const next = [...processors];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
