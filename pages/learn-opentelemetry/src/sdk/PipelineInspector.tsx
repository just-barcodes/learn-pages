import { useState } from "react";
import {
  BURST_SIZES,
  EXIT_AT_SECONDS,
  EXPORT_TIMEOUT_SECONDS,
  MAX_EXPORT_BATCH_SIZE,
  MAX_QUEUE_SIZE,
  SCHEDULED_DELAY_SECONDS,
  defaultPipeline,
  runPipeline,
  type PipelineConfig,
  type PipelineResult,
} from "./pipeline";

type StageId = "api" | "sampler" | "processor" | "exporter" | "backend";

interface StageView {
  id: StageId;
  /** What the count measures, for a count of n. */
  unit: (n: number) => string;
  /** Whether the stage exists only when an SDK is installed. */
  needsSdk: boolean;
  name: string;
  count: (r: PipelineResult) => number;
  lost: (r: PipelineResult) => string | null;
  explain: (c: PipelineConfig, r: PipelineResult) => string;
}

const formatCount = (x: number) => x.toLocaleString("en-US");

const STAGES: StageView[] = [
  {
    id: "api",
    unit: () => "spans started",
    needsSdk: false,
    name: "API: start and end span",
    count: (r) => r.started,
    lost: () => null,
    explain: (c) =>
      c.sdk
        ? "The code calls the API. The API hands each call to the registered TracerProvider, which belongs to the SDK."
        : "No TracerProvider is registered, so the API returns non-recording spans. Setting attributes and ending spans does nothing. No IDs are generated and nothing is stored or sent. The cost is a few function calls per span.",
  },
  {
    id: "sampler",
    unit: () => "recorded",
    needsSdk: true,
    name: "Sampler",
    count: (r) => r.recorded,
    lost: (r) => (r.droppedBySampler ? `${formatCount(r.droppedBySampler)} not recorded` : null),
    explain: (c) =>
      c.sampler === "parentbased_traceidratio"
        ? "These spans start new traces, so the 10% ratio decides and records a tenth of them. A dropped span records nothing, but its context still propagates with the sampled flag off (section 6)."
        : "The default sampler, parentbased_always_on, records every span that starts a trace and every span whose parent was sampled (section 6).",
  },
  {
    id: "processor",
    unit: () => "handed to exporter",
    needsSdk: true,
    name: "Span processor",
    count: (r) => r.recorded - r.droppedQueueFull - r.lostAtExit,
    lost: (r) => {
      const parts = [];
      if (r.droppedQueueFull) parts.push(`${formatCount(r.droppedQueueFull)} dropped, queue full`);
      if (r.lostAtExit) parts.push(`${formatCount(r.lostAtExit)} still queued at exit`);
      return parts.length ? parts.join(", ") : null;
    },
    explain: (c, r) => {
      if (c.processor === "simple")
        return "The simple processor passes each span to the exporter as soon as it ends: one export call per span. Fine for tests and debugging; in production it means one request per span.";
      const parts = [
        `The batch processor puts ended spans in a queue of ${formatCount(MAX_QUEUE_SIZE)}. It exports when ${formatCount(MAX_EXPORT_BATCH_SIZE)} are waiting or every ${SCHEDULED_DELAY_SECONDS} seconds, one batch at a time.`,
      ];
      if (r.droppedQueueFull)
        parts.push("The exporter is down, so the queue fills and further spans are dropped.");
      if (!c.exporterUp && r.exportCalls > 0)
        parts.push(
          r.lostAtExit
            ? `An export call starts and hangs until the ${EXPORT_TIMEOUT_SECONDS}-second export timeout, so nothing else leaves the queue. What is still queued is lost when the process exits.`
            : `On shutdown it starts one export call for what is left in the queue. That call hangs until the ${EXPORT_TIMEOUT_SECONDS}-second export timeout.`,
        );
      else if (r.lostAtExit)
        parts.push(
          `The process exits after ${EXIT_AT_SECONDS} seconds without calling shutdown, before the timer fires, so the spans still in the queue are lost.`,
        );
      else if (c.shutdown) parts.push("On shutdown it exports what is left in the queue.");
      return parts.join(" ");
    },
  },
  {
    id: "exporter",
    unit: (n) => (n === 1 ? "export call" : "export calls"),
    needsSdk: true,
    name: "OTLP exporter",
    count: (r) => r.exportCalls,
    lost: (r) =>
      r.exportFailed ? `${formatCount(r.exportFailed)} spans in unanswered calls` : null,
    explain: (c, r) => {
      if (c.exporterUp && r.exportCalls === 0)
        return "No export call was made: no full batch was waiting, and the process exited before the timer fired.";
      if (c.exporterUp)
        return `${formatCount(r.exportCalls)} ${r.exportCalls === 1 ? "export call" : "export calls"}, each one OTLP request to the endpoint.`;
      const calls =
        c.processor === "simple"
          ? `Every span gets its own export call, and each one keeps retrying with backoff until the ${EXPORT_TIMEOUT_SECONDS}-second export timeout. All of them are still waiting when the process exits, so the spans are lost. The application sees no error.`
          : r.exportCalls
            ? `The first export call keeps retrying with backoff until the ${EXPORT_TIMEOUT_SECONDS}-second export timeout. The application sees no error.`
            : "No export started: no full batch was waiting, and nothing flushed the queue before the exit.";
      return `The endpoint does not answer. ${calls}`;
    },
  },
  {
    id: "backend",
    unit: () => "spans received",
    needsSdk: false,
    name: "Collector or backend",
    count: (r) => r.delivered,
    lost: () => null,
    explain: (_c, r) => `${formatCount(r.delivered)} of ${formatCount(r.started)} spans arrive.`,
  },
];

/** Starting points: the default, two ways spans get lost, and a common misconception. */
const PRESETS: { name: string; config: PipelineConfig }[] = [
  { name: "Reset to default", config: defaultPipeline },
  { name: "Short job without shutdown", config: { ...defaultPipeline, shutdown: false } },
  {
    name: "Endpoint down during a burst",
    config: { ...defaultPipeline, spans: BURST_SIZES[1], exporterUp: false },
  },
  { name: "API without an SDK", config: { ...defaultPipeline, sdk: false } },
];

const sameConfig = (a: PipelineConfig, b: PipelineConfig) =>
  (Object.keys(a) as (keyof PipelineConfig)[]).every((key) => a[key] === b[key]);

export function PipelineInspector() {
  const [config, setConfig] = useState<PipelineConfig>(defaultPipeline);
  const [openStageId, setOpenStageId] = useState<StageId>("processor");
  const set = (change: Partial<PipelineConfig>) => setConfig((c) => ({ ...c, ...change }));
  const result = runPipeline(config);
  const stage = STAGES.find((s) => s.id === openStageId) ?? STAGES[0];
  const isInactive = (s: StageView) => !config.sdk && s.needsSdk;

  return (
    <figure className="inspector">
      <fieldset className="presets">
        <legend>Start from</legend>
        {PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            aria-pressed={sameConfig(config, preset.config)}
            onClick={() => setConfig(preset.config)}
          >
            {preset.name}
          </button>
        ))}
      </fieldset>
      <fieldset className="inspector__controls">
        <legend>Setup of one service</legend>
        <label className="check">
          <input
            type="checkbox"
            checked={config.sdk}
            onChange={(e) => set({ sdk: e.target.checked })}
          />
          SDK installed and registered
        </label>
        <label className="field">
          Spans ended in one second
          <select value={config.spans} onChange={(e) => set({ spans: Number(e.target.value) })}>
            {BURST_SIZES.map((n) => (
              <option key={n} value={n}>
                {formatCount(n)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Sampler
          <select
            value={config.sampler}
            onChange={(e) => set({ sampler: e.target.value as PipelineConfig["sampler"] })}
          >
            <option value="parentbased_always_on">parentbased_always_on (default)</option>
            <option value="parentbased_traceidratio">parentbased_traceidratio, 0.1</option>
          </select>
        </label>
        <label className="field">
          Span processor
          <select
            value={config.processor}
            onChange={(e) => set({ processor: e.target.value as PipelineConfig["processor"] })}
          >
            <option value="batch">batch</option>
            <option value="simple">simple</option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={config.exporterUp}
            onChange={(e) => set({ exporterUp: e.target.checked })}
          />
          Exporter endpoint reachable
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={config.shutdown}
            onChange={(e) => set({ shutdown: e.target.checked })}
          />
          App calls shutdown before it exits
        </label>
      </fieldset>

      <ol className="stages" aria-label="Span pipeline">
        {STAGES.map((s) => {
          const inactive = isInactive(s);
          const lost = inactive ? null : s.lost(result);
          const count = s.count(result);
          return (
            <li key={s.id} className="stage" data-inactive={inactive ? "" : undefined}>
              <button
                type="button"
                aria-pressed={openStageId === s.id}
                onClick={() => setOpenStageId(s.id)}
              >
                <span className="stage__name">{s.name}</span>
                <span className="stage__count">
                  {inactive ? "none" : `${formatCount(count)} ${s.unit(count)}`}
                </span>
                {lost && <span className="stage__lost bad">{lost}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="inspector__explain" aria-live="polite">
        <strong>{stage.name}.</strong>{" "}
        {isInactive(stage)
          ? `Without an SDK there is no ${stage.id}.`
          : stage.explain(config, result)}
      </p>
      <figcaption>
        Simplified: an exporter that is up keeps pace with the burst, one that is down never
        answers, and retry timing is left out. The burst ends at second 1 and the process exits at
        second {EXIT_AT_SECONDS}, before the {EXPORT_TIMEOUT_SECONDS}-second export timeout would
        end a call. Every span counts as a trace root, so the ratio sampler keeps a tenth of the
        spans; a real one decides once per trace. Queue and batch sizes are the specification’s
        defaults.
      </figcaption>
    </figure>
  );
}
