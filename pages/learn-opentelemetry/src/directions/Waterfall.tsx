import '@fontsource/inter-tight/400.css'
import '@fontsource/inter-tight/600.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/600.css'
import './waterfall.css'
import { AUDIENCE, GOALS, SCOPE, SECTIONS, TITLE, VERSION } from '../content'
import { FAULT_LABELS, TIMELINE_END_MS, buildTrace, tracesOf, type Faults } from '../trace'
import { useFaults } from '../useFaults'

// Direction A: the page looks like a trace viewer. The section list is drawn as
// spans of one long trace, and the trace builder is a live waterfall.

export function Waterfall(_props: { subpath: string }) {
  const { faults, toggle } = useFaults()
  const spans = buildTrace(faults)
  const traces = tracesOf(spans)
  const dropped = spans.filter((s) => !s.sampled).length

  return (
    <div className="wf">
      <header className="wf__head">
        <p className="wf__crumb">
          trace <code>4bf92f35…0e4736</code> · 3 services · 7 spans
        </p>
        <h1>{TITLE}</h1>
        <p className="wf__lede">
          A trace is never sent anywhere as a whole. Each service exports its own spans; a backend
          joins them later by ID. This page follows one checkout request to show how.
        </p>
        <p className="wf__meta">{AUDIENCE}</p>
        <p className="wf__meta">{SCOPE}</p>
        <p className="wf__meta">
          <span className="draft-label">Placeholder</span>
          {VERSION}
        </p>
      </header>

      <section className="wf__goals" aria-labelledby="wf-goals">
        <h2 id="wf-goals">After this page you can</h2>
        <ol>
          {GOALS.map((g, i) => (
            <li key={g}>
              <span className="wf__goal-id">G{i + 1}</span> {g}
            </li>
          ))}
        </ol>
      </section>

      <section className="wf__builder" aria-labelledby="wf-builder">
        <h2 id="wf-builder">Trace builder</h2>
        <p className="wf__hint">
          <span className="draft-label">Sketch</span>
          Break something and watch the waterfall. Orphaned spans start their own trace.
        </p>
        <fieldset className="wf__toggles">
          <legend>Break</legend>
          {(Object.keys(FAULT_LABELS) as (keyof Faults)[]).map((key) => (
            <label key={key}>
              <input type="checkbox" checked={faults[key]} onChange={() => toggle(key)} />
              {FAULT_LABELS[key]}
            </label>
          ))}
        </fieldset>
        <div className="wf__traces">
          {traces.length === 0 && (
            <p className="wf__empty">Nothing recorded: every span followed the unsampled root.</p>
          )}
          {traces.map((trace) => (
            <div key={trace[0].traceId} className="wf__trace">
              <p className="wf__trace-id">
                trace <code>{trace[0].traceId}</code>
                {trace[0].lostAt && <span className="wf__orphan"> context lost at {trace[0].lostAt}</span>}
              </p>
              {trace.map((s) => (
                <div key={s.spanId} className="wf__row" data-service={s.service}>
                  <span className="wf__name">
                    <span className="wf__svc">{s.service}</span> {s.name}
                  </span>
                  <span className="wf__lane">
                    <span
                      className="wf__bar"
                      style={{ left: `${(s.start / TIMELINE_END_MS) * 100}%`, width: `${(s.duration / TIMELINE_END_MS) * 100}%` }}
                    />
                  </span>
                  <code className="wf__ids">
                    {s.spanId.slice(0, 6)} ← {s.parentSpanId ? s.parentSpanId.slice(0, 6) : 'root'}
                  </code>
                </div>
              ))}
            </div>
          ))}
          {dropped > 0 && <p className="wf__dropped">{dropped} spans not recorded (sampled flag 00)</p>}
        </div>
      </section>

      <section className="wf__flow" aria-labelledby="wf-flow">
        <h2 id="wf-flow">Sections</h2>
        {SECTIONS.map((s, i) => (
          <article key={s.id} id={s.id} className="wf__section">
            <div className="wf__section-gutter" aria-hidden="true">
              <span style={{ marginLeft: `${i * 6}px` }} />
            </div>
            <div>
              <h3>{s.heading}</h3>
              <p className="wf__goals-tag">
                {s.goalIndexes.map((g) => (
                  <span key={g}>G{g + 1}</span>
                ))}
              </p>
              {s.before && <p className="wf__before">{s.before}</p>}
              <p>
                <span className="draft-label">Draft</span>
                {s.draft}
              </p>
            </div>
          </article>
        ))}
      </section>
    </div>
  )
}
