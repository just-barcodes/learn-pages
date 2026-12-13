import {
  AUDIENCE,
  EXAMPLE,
  GOALS,
  MENTAL_MODEL,
  OUT_OF_SCOPE,
  SECTIONS,
  TITLE,
  TOOLS,
} from "../content";
import { Placeholder } from "../Placeholder";
import { useTrace } from "../useTrace";
import "./terminal.css";

/** Direction A: one long page in a terminal look, following the running example. */
export function Terminal() {
  const trace = useTrace();
  return (
    <main className="dir-terminal">
      <header className="t-hero">
        <p className="t-prompt">
          <span aria-hidden="true">$ </span>
          {EXAMPLE}
        </p>
        <h1>{TITLE}</h1>
        <p className="t-lede">
          <Placeholder label="Draft" />
          {MENTAL_MODEL}
        </p>
        <p className="t-meta">
          <Placeholder label="Draft" />
          For: {AUDIENCE} Leaves out: {OUT_OF_SCOPE}
        </p>
        <section className="t-goals" aria-labelledby="t-goals-h">
          <h2 id="t-goals-h">
            <span aria-hidden="true"># </span>after this page you can
          </h2>
          <ol>
            {GOALS.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ol>
        </section>
      </header>

      <section className="t-trace" aria-labelledby="t-trace-h">
        <h2 id="t-trace-h">Run trace</h2>
        <p className="t-note">
          Interaction sketch. Step through the chain; the panel shows what exists afterwards. Docker
          rootful, Podman rootless. Simplified, networking left out, not yet checked against the
          sources.
        </p>
        <div className="t-tabs" role="group" aria-label="Tool">
          {TOOLS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={trace.tool === t}
              onClick={() => trace.switchTool(t)}
            >
              {t === "podman" ? "rootless podman run" : "docker run"}
            </button>
          ))}
        </div>
        <div className="t-trace-grid">
          <ol className="t-log">
            {trace.steps.map((step, i) => (
              <li
                key={step.actor + step.action}
                className={
                  i === trace.stepIndex ? "is-current" : i < trace.stepIndex ? "is-done" : ""
                }
              >
                <button
                  type="button"
                  aria-current={i === trace.stepIndex ? "step" : undefined}
                  onClick={() => trace.setStepIndex(i)}
                >
                  <span className="t-actor">{step.actor}</span> {step.action}
                </button>
              </li>
            ))}
          </ol>
          <div className="t-state">
            <p className="t-state-label">after step {trace.stepIndex + 1}</p>
            <p className="t-state-value" aria-live="polite">
              {trace.current.stateAfter}
            </p>
            <div className="t-buttons">
              <button type="button" onClick={trace.prev} aria-disabled={trace.stepIndex === 0}>
                ← prev
              </button>
              <button
                type="button"
                onClick={trace.next}
                aria-disabled={trace.stepIndex === trace.steps.length - 1}
              >
                next →
              </button>
            </div>
          </div>
        </div>
      </section>

      {SECTIONS.map((s, i) => (
        <section key={s.id} id={s.id} className="t-section">
          <h2>
            <span className="t-num">{String(i + 1).padStart(2, "0")}</span> {s.title}
          </h2>
          <p className="t-goal">{s.goalRefs}</p>
          <p>
            <Placeholder />
            {s.blurb}
          </p>
        </section>
      ))}
    </main>
  );
}
