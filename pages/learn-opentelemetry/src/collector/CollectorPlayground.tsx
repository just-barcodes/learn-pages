import { useEffect, useId, useRef, useState } from "react";
import {
  ALL_EXPORTERS,
  ALL_PROCESSORS,
  PASSWORD_KEY,
  REQUEST_COUNT,
  defaultCollector,
  move,
  runCollector,
  spanCount,
  toYaml,
  type CheckoutRequest,
  type CollectorConfig,
  type ExporterName,
  type ProcessorName,
} from "./collector";

const PROCESSOR_LABELS: Record<ProcessorName, string> = {
  memory_limiter: "memory_limiter: refuse data when memory runs high",
  "attributes/drop-password": `attributes/drop-password: delete ${PASSWORD_KEY}`,
  tail_sampling: "tail_sampling: keep some traces, drop the rest",
};

/** One cell per request: filled when it is still in the data, marked when it failed or still has the password. The text beside it says the same for screen readers. */
function Strip({ requests }: { requests: CheckoutRequest[] }) {
  const present = new Map(requests.map((r) => [r.index, r]));
  return (
    <span className="strip" aria-hidden="true">
      {Array.from({ length: REQUEST_COUNT }, (_, i) => {
        const r = present.get(i);
        return (
          <span
            key={i}
            className="strip__cell"
            data-kept={r ? "" : undefined}
            data-failed={r?.failed ? "" : undefined}
            data-has-password={r?.hasPassword ? "" : undefined}
          />
        );
      })}
    </span>
  );
}

function describe(requests: CheckoutRequest[]): string {
  const failedCount = requests.filter((r) => r.failed).length;
  const withPasswordCount = requests.filter((r) => r.hasPassword).length;
  return `${requests.length} of ${REQUEST_COUNT} requests (${spanCount(requests)} spans), ${failedCount} with an error, ${
    withPasswordCount ? `${withPasswordCount} still carrying ${PASSWORD_KEY}` : `no ${PASSWORD_KEY}`
  }`;
}

interface Preset {
  name: string;
  order: ProcessorName[];
  enabled: ProcessorName[];
  options: Omit<CollectorConfig, "processors">;
}

/** Starting points: the default, a full pipeline, a misordered one, and one that cannot start. */
const PRESETS: Preset[] = [
  {
    name: "Reset to default",
    order: ALL_PROCESSORS,
    enabled: defaultCollector.processors,
    options: defaultCollector,
  },
  {
    name: "Redact and sample",
    order: ALL_PROCESSORS,
    enabled: ALL_PROCESSORS,
    options: defaultCollector,
  },
  {
    name: "memory_limiter last",
    order: ["attributes/drop-password", "tail_sampling", "memory_limiter"],
    enabled: ALL_PROCESSORS,
    options: defaultCollector,
  },
  {
    name: "No exporter",
    order: ALL_PROCESSORS,
    enabled: defaultCollector.processors,
    options: { ...defaultCollector, exporters: [] },
  },
];

const sameList = <T,>(a: readonly T[], b: readonly T[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

export function CollectorPlayground() {
  // Every processor keeps its place in the list, enabled or not, so focus never jumps.
  // The pipeline is the enabled processors in that order.
  const [order, setOrder] = useState<ProcessorName[]>(ALL_PROCESSORS);
  const [enabled, setEnabled] = useState<ProcessorName[]>(defaultCollector.processors);
  const [options, setOptions] = useState<Omit<CollectorConfig, "processors">>(defaultCollector);
  const config: CollectorConfig = {
    ...options,
    processors: order.filter((p) => enabled.includes(p)),
  };
  const set = (change: Partial<Omit<CollectorConfig, "processors">>) =>
    setOptions((o) => ({ ...o, ...change }));
  const result = runCollector(config);
  const idBase = useId();
  const moveButtonId = (row: number, direction: "up" | "down") => `${idBase}-${row}-${direction}`;
  const focusAfterMove = useRef<string | null>(null);

  useEffect(() => {
    if (!focusAfterMove.current) return;
    document.getElementById(focusAfterMove.current)?.focus();
    focusAfterMove.current = null;
  });

  const isEnabled = (name: ProcessorName) => enabled.includes(name);
  const isActive = (p: Preset) =>
    sameList(order, p.order) &&
    sameList(
      config.processors,
      p.order.filter((name) => p.enabled.includes(name)),
    ) &&
    sameList(options.exporters, p.options.exporters) &&
    options.keepErrors === p.options.keepErrors &&
    options.samplePercent === p.options.samplePercent;
  const applyPreset = (p: Preset) => {
    setOrder(p.order);
    setEnabled(p.enabled);
    setOptions(p.options);
  };
  const toggleProcessor = (name: ProcessorName, enable: boolean) =>
    setEnabled((names) => (enable ? [...names, name] : names.filter((p) => p !== name)));
  const moveProcessor = (name: ProcessorName, by: -1 | 1, buttonId: string) => {
    focusAfterMove.current = buttonId;
    setOrder((names) => move(names, name, by));
  };
  const toggleExporter = (name: ExporterName, on: boolean) =>
    set({
      exporters: on
        ? ALL_EXPORTERS.filter((e) => e === name || config.exporters.includes(e))
        : config.exporters.filter((e) => e !== name),
    });

  return (
    <figure className="playground">
      <fieldset className="presets">
        <legend>Start from</legend>
        {PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            aria-pressed={isActive(preset)}
            onClick={() => applyPreset(preset)}
          >
            {preset.name}
          </button>
        ))}
      </fieldset>
      <div className="playground__grid">
        <div className="playground__controls">
          <fieldset>
            <legend>Processors, in pipeline order</legend>
            <ol className="processors">
              {order.map((name, i) => {
                return (
                  <li key={name} data-disabled={isEnabled(name) ? undefined : ""}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={isEnabled(name)}
                        onChange={(e) => toggleProcessor(name, e.target.checked)}
                      />
                      {PROCESSOR_LABELS[name]}
                    </label>
                    <span className="processors__move">
                      <button
                        type="button"
                        id={moveButtonId(i, "up")}
                        aria-label={`Move ${name} up`}
                        aria-disabled={i === 0}
                        onClick={() => i > 0 && moveProcessor(name, -1, moveButtonId(i - 1, "up"))}
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        id={moveButtonId(i, "down")}
                        aria-label={`Move ${name} down`}
                        aria-disabled={i === order.length - 1}
                        onClick={() =>
                          i < order.length - 1 &&
                          moveProcessor(name, 1, moveButtonId(i + 1, "down"))
                        }
                      >
                        Down
                      </button>
                    </span>
                  </li>
                );
              })}
            </ol>
          </fieldset>

          <fieldset disabled={!isEnabled("tail_sampling")}>
            <legend>tail_sampling policies</legend>
            {!isEnabled("tail_sampling") && (
              <p className="fieldset__note">Switch on tail_sampling above to set its policies.</p>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={config.keepErrors}
                onChange={(e) => set({ keepErrors: e.target.checked })}
              />
              Keep every trace with an error
            </label>
            <label className="field">
              Keep this share of all traces
              <select
                value={config.samplePercent}
                onChange={(e) =>
                  set({ samplePercent: Number(e.target.value) as CollectorConfig["samplePercent"] })
                }
              >
                <option value={10}>10%</option>
                <option value={50}>50%</option>
                <option value={100}>100%</option>
              </select>
            </label>
          </fieldset>

          <fieldset>
            <legend>Exporters</legend>
            {ALL_EXPORTERS.map((name) => (
              <label key={name} className="check">
                <input
                  type="checkbox"
                  checked={config.exporters.includes(name)}
                  onChange={(e) => toggleExporter(name, e.target.checked)}
                />
                <code>{name}</code>
              </label>
            ))}
          </fieldset>
        </div>

        <div className="flow">
          <p className="visually-hidden" aria-live="polite">
            {result.startupErrors.length > 0
              ? result.startupErrors.join(" ")
              : `Pipeline: ${config.processors.join(", ") || "no processors"}. Each exporter sends ${describe(result.stages[result.stages.length - 1].requests)}.`}
          </p>
          <p className="flow__legend">
            One cell per request, empty once dropped. <span className="key key--kept" /> still in
            the data, <span className="key key--failed" /> failed request (striped),{" "}
            <span className="key key--has-password" /> still has {PASSWORD_KEY}.
          </p>
          {result.startupErrors.map((e) => (
            <p key={e} className="bad flow__error">
              {e}
            </p>
          ))}
          <ol className="flow__stages">
            {result.stages.map((s, i) => (
              <li key={s.name}>
                <span className="flow__name">
                  {i === 0 ? "after the otlp receiver" : `after ${s.name}`}
                </span>
                <Strip requests={s.requests} />
                <span className="flow__count">{describe(s.requests)}</span>
              </li>
            ))}
            {result.exported.map((e) => (
              <li key={e.name} className="flow__out">
                <span className="flow__name">
                  sent by <code>{e.name}</code>
                </span>
                <Strip requests={e.requests} />
                <span className="flow__count">{describe(e.requests)}</span>
              </li>
            ))}
          </ol>
          {result.notes.map((note) => (
            <p key={note} className="flow__note">
              {note}
            </p>
          ))}
        </div>

        {/* Before the YAML in the DOM, so the result follows the controls for every reader;
            on wide screens the grid places the YAML next to the controls. */}
        <pre className="yaml">
          <code>{toYaml(config)}</code>
        </pre>
      </div>
      <figcaption>
        Twenty checkout requests, seven spans each, pass through one traces pipeline. Simplified:
        the probabilistic policy in fact hashes each trace ID, so 10% means about two in twenty, not
        exactly two.
      </figcaption>
    </figure>
  );
}
