import '@fontsource/source-serif-4/400.css'
import '@fontsource/source-serif-4/400-italic.css'
import '@fontsource/source-serif-4/600.css'
import '@fontsource/source-code-pro/400.css'
import './guide.css'
import { useEffect, useRef, useState } from 'react'
import { AUDIENCE, GOALS, SCOPE, SECTIONS, TITLE, VERSION } from '../content'
import { FAULT_LABELS, buildTrace, stepNote, traceparent, type Faults } from '../trace'
import { useFaults } from '../useFaults'

// Direction C: a calm reference text with one section at a time (tabs) instead of
// one long page. Each section has its own URL, #/guide/<section id>. The trace
// builder steps through the request one span at a time.

type StepState = ReturnType<typeof useFaults> & { step: number; setStep: (step: number) => void }

function StepThrough({ faults, toggle, step, setStep }: StepState) {
  const spans = buildTrace(faults)
  const span = spans[step]
  const last = spans.length - 1
  // aria-disabled instead of disabled keeps keyboard focus on the button at either end.
  const go = (to: number) => {
    if (to >= 0 && to <= last) setStep(to)
  }

  return (
    <figure className="gd__builder">
      <figcaption>
        <span className="draft-label">Sketch</span>
        Trace builder
      </figcaption>
      <p className="gd__note" aria-live="polite">
        Step {step + 1} of {spans.length}: {stepNote(span)}
      </p>
      <dl className="gd__ctx">
        <dt>span</dt>
        <dd>
          {span.service} · {span.name}
        </dd>
        <dt>trace ID</dt>
        <dd>
          <code>{span.traceId}</code>
          {span.lostAt && <em className="gd__bad"> new trace: context lost at the {span.lostAt} hop</em>}
        </dd>
        <dt>parent</dt>
        <dd>
          <code>{span.parentSpanId ?? 'none (root)'}</code>
        </dd>
        <dt>context</dt>
        <dd>
          <code>{traceparent(span)}</code>
        </dd>
        <dt>recorded</dt>
        <dd>{span.sampled ? 'yes' : <em className="gd__bad">no, sampled flag is 00</em>}</dd>
      </dl>
      <div className="gd__steps">
        <button type="button" onClick={() => go(step - 1)} aria-disabled={step === 0}>
          Previous
        </button>
        <ol aria-label="Spans">
          {spans.map((s, i) => (
            <li key={s.spanId} aria-current={i === step ? 'step' : undefined} data-lost={s.lostAt ? '' : undefined}>
              {i + 1}
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => go(step + 1)} aria-disabled={step === last}>
          Next
        </button>
      </div>
      <fieldset className="gd__toggles">
        <legend>What if</legend>
        {(Object.keys(FAULT_LABELS) as (keyof Faults)[]).map((key) => (
          <label key={key}>
            <input type="checkbox" checked={faults[key]} onChange={() => toggle(key)} />
            {FAULT_LABELS[key]}
          </label>
        ))}
      </fieldset>
    </figure>
  )
}

export function Guide({ subpath }: { subpath: string }) {
  // Builder state lives here so it survives switching sections.
  const faultState = useFaults()
  const [step, setStep] = useState(0)
  const section = SECTIONS.find((s) => s.id === subpath) ?? SECTIONS[0]
  const index = SECTIONS.indexOf(section)
  // After a section change (not on first load), move focus to the new heading
  // so keyboard and screen reader users land on the content that changed.
  const heading = useRef<HTMLHeadingElement>(null)
  const shownSection = useRef(section.id)
  useEffect(() => {
    if (shownSection.current === section.id) return
    shownSection.current = section.id
    heading.current?.focus()
  }, [section.id])

  return (
    <div className="gd">
      <header className="gd__head">
        <h1>{TITLE}</h1>
        <p className="gd__lede">
          Code calls a thin API. A pluggable SDK decides what to record and exports it. Context rides
          along between services, and a backend assembles the trace from the pieces.
        </p>
        <div className="gd__about">
          <p>{AUDIENCE}</p>
          <p>{SCOPE}</p>
          <p>
            <span className="draft-label">Placeholder</span>
            {VERSION}
          </p>
        </div>
        <h2>After this page you can</h2>
        <ol className="gd__goals">
          {GOALS.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ol>
      </header>

      <div className="gd__body">
        <nav className="gd__toc" aria-label="Sections">
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#/guide/${s.id}`} aria-current={s.id === section.id ? 'page' : undefined}>
                  {s.heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article className="gd__section" id={section.id}>
          <p className="gd__kicker">
            Section {index + 1} · goals {section.goalIndexes.map((g) => g + 1).join(', ')}
          </p>
          <h2 ref={heading} tabIndex={-1}>
            {section.heading}
          </h2>
          {section.before && <p className="gd__before">{section.before}</p>}
          <p>
            <span className="draft-label">Draft</span>
            {section.draft}
          </p>
          {section.id === 'request' && <StepThrough {...faultState} step={step} setStep={setStep} />}
        </article>
      </div>
    </div>
  )
}
