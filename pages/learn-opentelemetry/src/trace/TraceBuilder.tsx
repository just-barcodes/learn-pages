import { useId, useState } from "react";
import {
  TIMELINE_END_MS,
  buildTrace,
  crossings,
  defaultScenario,
  depthIn,
  groupTraces,
  parentMissing,
  type Scenario,
} from "./trace";

export type Control = "before" | "noPropagator" | "threadPool" | "queue" | "sampling";

/** How far each nesting level indents a span name in the waterfall. */
const INDENT_PER_DEPTH_EM = 0.8;

/** The first 8 hex digits are enough to tell the spans of one trace apart. */
const shortId = (id: string) => id.slice(0, 8);

const CHECKBOXES: { control: Control; key: keyof Scenario; label: string }[] = [
  {
    control: "before",
    key: "before",
    label: "Before OpenTelemetry: frontend uses Zipkin’s Brave, checkout and email a Jaeger client",
  },
  { control: "noPropagator", key: "noPropagator", label: "checkout has no propagator registered" },
  {
    control: "threadPool",
    key: "threadPoolDropsContext",
    label: "Thread pool does not carry context",
  },
  { control: "queue", key: "queueSkipsExtract", label: "email consumer does not extract context" },
];

interface Props {
  /** Which switches this instance shows. None shows the intact request. */
  controls: Control[];
  /** Show what crosses each boundary. */
  showCrossings?: boolean;
}

export function TraceBuilder({ controls, showCrossings = false }: Props) {
  const [scenario, setScenario] = useState<Scenario>(defaultScenario);
  const set = (change: Partial<Scenario>) => setScenario((s) => ({ ...s, ...change }));
  const spans = buildTrace(scenario);
  const groups = groupTraces(spans);
  const notExported = spans.filter((s) => !s.sampled).length;
  const idBase = useId();
  const checkboxes = CHECKBOXES.filter((c) => controls.includes(c.control));
  // One switch needs no reset; several do.
  const hasReset = controls.length > 1 || controls.includes("sampling");

  return (
    <figure className="builder">
      {controls.length > 0 && (
        <fieldset className="builder__controls">
          <legend>Change the setup</legend>
          {checkboxes.map(({ key, label }) => (
            <label key={key} className="check">
              <input
                type="checkbox"
                checked={scenario[key] as boolean}
                onChange={(e) => set({ [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          {controls.includes("sampling") && (
            <>
              <fieldset className="builder__choice">
                <legend>frontend samples 10% of new traces. This request is</legend>
                <label className="check">
                  <input
                    type="radio"
                    name={`${idBase}-root`}
                    checked={scenario.rootSampled}
                    onChange={() => set({ rootSampled: true })}
                  />
                  in the 10%
                </label>
                <label className="check">
                  <input
                    type="radio"
                    name={`${idBase}-root`}
                    checked={!scenario.rootSampled}
                    onChange={() => set({ rootSampled: false })}
                  />
                  in the other 90%
                </label>
              </fieldset>
              <fieldset className="builder__choice">
                <legend>checkout’s sampler is</legend>
                <label className="check">
                  <input
                    type="radio"
                    name={`${idBase}-checkout`}
                    checked={scenario.checkoutSampler === "parentbased_always_on"}
                    onChange={() => set({ checkoutSampler: "parentbased_always_on" })}
                  />
                  <span>
                    <code>parentbased_always_on</code> (the default)
                  </span>
                </label>
                <label className="check">
                  <input
                    type="radio"
                    name={`${idBase}-checkout`}
                    checked={scenario.checkoutSampler === "always_on"}
                    onChange={() => set({ checkoutSampler: "always_on" })}
                  />
                  <span>
                    <code>always_on</code>, which ignores the parent
                  </span>
                </label>
              </fieldset>
            </>
          )}
          {hasReset && (
            <button
              type="button"
              className="builder__reset"
              onClick={() => setScenario(defaultScenario)}
            >
              Reset to the intact request
            </button>
          )}
        </fieldset>
      )}

      <div className="waterfall">
        <p className="waterfall__summary" aria-live="polite">
          {summary(groups.length, notExported, scenario.before)}
        </p>
        {groups.map((group) => (
          <div key={group.backend + group.traceId} className="waterfall__trace">
            <p className="waterfall__head">
              {scenario.before && <strong>{group.backend}: </strong>}
              trace <code>{group.traceId}</code>
            </p>
            <ol className="waterfall__rows">
              {group.spans.map((s) => (
                <li key={s.spanId} className="row" data-service={s.service}>
                  <span
                    className="row__name"
                    style={{ paddingLeft: `${depthIn(s, group.spans) * INDENT_PER_DEPTH_EM}em` }}
                  >
                    <span className="row__service">{s.service}</span> {s.name}
                  </span>
                  <span className="row__lane" aria-hidden="true">
                    <span
                      className="row__bar"
                      style={{
                        left: `${(s.start / TIMELINE_END_MS) * 100}%`,
                        width: `${(s.duration / TIMELINE_END_MS) * 100}%`,
                      }}
                    />
                  </span>
                  <span className="row__ids">
                    span <code>{shortId(s.spanId)}</code>, parent{" "}
                    {s.parentSpanId ? <code>{shortId(s.parentSpanId)}</code> : "none"}
                    {s.lostAt && (
                      <em className="bad"> (context lost at the {hopName(s.lostAt)})</em>
                    )}
                    {parentMissing(s, spans) && <em className="bad"> (parent never arrives)</em>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>

      {showCrossings && (
        <table className="crossings">
          <caption>What crosses each boundary</caption>
          <thead>
            <tr>
              <th scope="col">Boundary</th>
              <th scope="col">Sent</th>
              <th scope="col">Receiver</th>
            </tr>
          </thead>
          <tbody>
            {crossings(spans, scenario).map((c) => (
              <tr key={c.hop} data-lost={c.lost ? "" : undefined}>
                <th scope="row">{c.boundary}</th>
                <td data-label="Sent">
                  {c.carried.map((line) => (
                    <code key={line} className="crossings__line">
                      {line}
                    </code>
                  ))}
                </td>
                <td data-label="Receiver">{c.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}

function hopName(hop: string): string {
  return hop === "http" ? "HTTP call" : hop === "thread" ? "thread pool" : "queue";
}

function summary(traces: number, notExported: number, before: boolean): string {
  if (traces === 0) return `No spans exported. All ${notExported} spans carry sampled flag 00.`;
  const where = before ? " in two backends" : "";
  const parts = [`${traces} ${traces === 1 ? "trace" : "traces"}${where}`];
  if (notExported > 0) parts.push(`${notExported} spans not exported (sampled flag 00)`);
  return parts.join(", ") + ".";
}
