import '@fontsource/red-hat-mono/400.css'
import '@fontsource/red-hat-mono/600.css'
import '@fontsource/red-hat-text/400.css'
import '@fontsource/red-hat-text/600.css'
import './wire.css'
import { AUDIENCE, GOALS, SCOPE, SECTIONS, TITLE, VERSION } from '../content'
import { FAULT_LABELS, boundaryCrossing, buildTrace, type Faults } from '../trace'
import { useFaults } from '../useFaults'

// Direction B: wire-level. The page leads with the bytes that actually move:
// the traceparent header, message headers, OTLP exports. The trace builder is a
// hop-by-hop log of what each boundary carries.

const SERVICES = ['frontend', 'checkout', 'email'] as const

export function Wire(_props: { subpath: string }) {
  const { faults, toggle } = useFaults()
  const spans = buildTrace(faults)

  return (
    <div className="wr">
      <header className="wr__head">
        <h1>{TITLE}</h1>
        <div className="wr__header-hero">
          <code>
            <span className="wr__f wr__f--v">00</span>-<span className="wr__f wr__f--t">4bf92f3577b34da6a3ce929d0e0e4736</span>-
            <span className="wr__f wr__f--p">53995c3f42cd8ad8</span>-<span className="wr__f wr__f--s">01</span>
          </code>
          <dl>
            <div>
              <dt>version</dt>
              <dd>1 byte</dd>
            </div>
            <div>
              <dt>trace-id</dt>
              <dd>16 bytes, shared by every span of the request</dd>
            </div>
            <div>
              <dt>parent-id</dt>
              <dd>8 bytes, the span that made this call</dd>
            </div>
            <div>
              <dt>flags</dt>
              <dd>sampled or not</dd>
            </div>
          </dl>
        </div>
        <p className="wr__lede">
          Fifty-five characters in one header are most of what holds a distributed trace together. This
          page follows them, and the OTLP exports beside them, through one checkout request.
        </p>
        <p className="wr__meta">{AUDIENCE}</p>
        <p className="wr__meta">{SCOPE}</p>
        <p className="wr__meta">
          <span className="draft-label">Placeholder</span>
          {VERSION}
        </p>
      </header>

      <section aria-labelledby="wr-goals">
        <h2 id="wr-goals">
          <span className="wr__num">§00</span> After this page you can
        </h2>
        <ul className="wr__goals">
          {GOALS.map((g, i) => (
            <li key={g}>
              <code>[{i + 1}]</code> {g}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="wr-builder">
        <h2 id="wr-builder">
          <span className="wr__num">§--</span> Trace builder
        </h2>
        <p>
          <span className="draft-label">Sketch</span>
          Each boundary, what crosses it, and the parent the next span ends up with.
        </p>
        <fieldset className="wr__toggles">
          <legend>Break something</legend>
          {(Object.keys(FAULT_LABELS) as (keyof Faults)[]).map((key) => (
            <button key={key} type="button" aria-pressed={faults[key]} onClick={() => toggle(key)}>
              {FAULT_LABELS[key]}
            </button>
          ))}
        </fieldset>
        <ol className="wr__log">
          {spans.map((s) => {
            const crossing = boundaryCrossing(s, spans, faults)
            return (
              <li key={s.spanId} className={s.sampled ? undefined : 'wr__log--dropped'}>
                {crossing && (
                  <div className="wr__hop">
                    <span className="wr__boundary">{crossing.boundary}</span>
                    <pre>{crossing.sent}</pre>
                  </div>
                )}
                <div className="wr__span">
                  <code>{s.service.padEnd(9)}</code> <span className="wr__name">{s.name}</span>{' '}
                  <code className="wr__dim">
                    span={s.spanId} parent={s.parentSpanId ?? '—'}
                  </code>
                  {s.lostAt && <strong className="wr__bad"> new trace {s.traceId.slice(0, 8)}…</strong>}
                  {!s.sampled && <strong className="wr__bad"> not recorded</strong>}
                </div>
              </li>
            )
          })}
        </ol>
        <div className="wr__exports">
          {SERVICES.map((svc) => {
            const own = spans.filter((s) => s.service === svc && s.sampled)
            return (
              <div key={svc}>
                <p className="wr__boundary">OTLP export from {svc}</p>
                <pre>{own.length ? own.map((s) => `${s.traceId.slice(0, 8)}… ${s.spanId}`).join('\n') : '(nothing)'}</pre>
              </div>
            )
          })}
        </div>
      </section>

      {SECTIONS.map((s, i) => (
        <section key={s.id} id={s.id} aria-labelledby={`wr-${s.id}`} className="wr__section">
          <h2 id={`wr-${s.id}`}>
            <span className="wr__num">§{String(i + 1).padStart(2, '0')}</span> {s.heading}
          </h2>
          {s.before && (
            <p className="wr__before">
              <code>-</code> {s.before}
            </p>
          )}
          <p>
            <span className="draft-label">Draft</span>
            {s.draft}
          </p>
          <p className="wr__dim">goals {s.goalIndexes.map((g) => `[${g + 1}]`).join(' ')}</p>
        </section>
      ))}
    </div>
  )
}
