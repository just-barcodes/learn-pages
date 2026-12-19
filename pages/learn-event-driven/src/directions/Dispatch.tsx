// Direction 2: a parcel dispatch board. Guide plus reference: one section at a time with its own
// URL, the reference sections grouped apart in the nav. Messages are shipping-label cards with
// their real headers, partitions and consumers are sorting chutes.
import { useEffect, useRef } from 'react'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/dm-mono/400.css'
import './dispatch.css'
import { ChannelControls, Verdict } from '../ChannelControls'
import { AUDIENCE, GUIDE_SECTIONS, REFERENCE_SECTIONS, SCOPE, SECTIONS, TITLE, VERSION, type Section } from '../content'
import { headersFor } from '../headers'
import { Draft, GoalList, GoalTags, LaterInteraction, SectionExtra } from '../parts'
import { parcelClass, scanLabel } from '../scanLabel'
import { showsOrderWarning, SIMPLIFIES, type PresetId } from '../channel'
import { useChannel, type ChannelState } from '../useChannel'
import { useRouteScroll } from '../useRouteScroll'

function Chutes({ state }: { state: ChannelState }) {
  const { config, result } = state
  return (
    <div className="dp-board">
      {result.partitions.length > 0 && (
        <section className="dp-chutes" aria-label="Partitions">
          {result.partitions.map((p) => (
            <div key={p.index} className="dp-chute">
              <h3>
                scans-{p.index} <span>{p.entries.length}</span>
              </h3>
              <ol>
                {p.entries.map((e) => (
                  <li key={e.seq} className={parcelClass(e.seq)}>
                    <span className="dp-off">{e.offset}</span> {scanLabel(e.seq)}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      )}
      <section className="dp-chutes dp-chutes--consumers" aria-label="Consumers">
        {result.lanes.map((lane) => (
          <div key={lane.id} className={`dp-chute dp-chute--${lane.role}`}>
            <h3>
              {lane.label} <span>{result.idle.includes(lane.id) ? 'idle' : `${lane.deliveries.length} scans`}</span>
            </h3>
            {lane.note && <p className="dp-note">{lane.note}</p>}
            <ol>
              {lane.deliveries.map((d) => (
                <li key={d.seq} className={`dp-label ${parcelClass(d.seq)} is-${d.status}`}>
                  <strong>{scanLabel(d.seq)}</strong>
                  {d.status !== 'ok' && <em>{d.status}</em>}
                  {showsOrderWarning(result, lane, d) && <em>order not guaranteed</em>}
                  <dl>
                    {headersFor(config, d).map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>
    </div>
  )
}

function ScanChannel({ preset, predict }: { preset: PresetId; predict: string }) {
  const state = useChannel(preset)
  return (
    <div className="dp-interaction">
      <p className="dp-predict">
        <Draft />
        Predict first: {predict} Then change one setting at a time.
      </p>
      <ChannelControls state={state} />
      <Verdict state={state} className="dp-verdict" />
      <Chutes state={state} />
      <p className="dp-simplify">{SIMPLIFIES}</p>
    </div>
  )
}

function Opening() {
  return (
    <header className="dp-open">
      <h1>{TITLE}</h1>
      <p className="dp-meta">
        <Draft />
        {AUDIENCE}
      </p>
      <p className="dp-meta">
        <Draft />
        {VERSION}
      </p>
      <div className="dp-open-grid">
        <div>
          <h2>After this page you can</h2>
          <GoalList />
        </div>
        <div>
          <h2>Scope</h2>
          <p>
            <Draft />
            {SCOPE}
          </p>
        </div>
      </div>
    </header>
  )
}

function Nav({ current }: { current: Section }) {
  const group = (sections: Section[]) =>
    sections.map((s) => (
      <li key={s.id}>
        <a href={`#/dispatch/${s.id}`} aria-current={s.id === current.id ? 'page' : undefined}>
          {s.heading}
        </a>
      </li>
    ))
  return (
    <nav className="dp-nav" aria-label="Sections">
      <h2>Guide</h2>
      <ol>{group(GUIDE_SECTIONS)}</ol>
      <h2>Reference</h2>
      <ul>{group(REFERENCE_SECTIONS)}</ul>
    </nav>
  )
}

export function Dispatch({ subpath }: { subpath: string }) {
  const index = Math.max(
    0,
    SECTIONS.findIndex((s) => s.id === subpath),
  )
  const section = SECTIONS[index]
  // Pager follows the nav: guide sections first, then reference.
  const order = [...GUIDE_SECTIONS, ...REFERENCE_SECTIONS]
  const at = order.indexOf(section)
  const prev = order[at - 1]
  const next = order[at + 1]
  // Each section is its own route; start it at the top.
  useRouteScroll(null, section.id)
  // After a route change, move focus to the new heading so keyboard and screen reader users land on it.
  const headingRef = useRef<HTMLHeadingElement>(null)
  // The section shown last. Null until the effect first runs, so the initial load (and a StrictMode re-run) does not move focus.
  const shownSection = useRef<string | null>(null)
  useEffect(() => {
    if (shownSection.current !== null && shownSection.current !== section.id) {
      headingRef.current?.focus({ preventScroll: true })
    }
    shownSection.current = section.id
  }, [section.id])
  return (
    <div className="dir-dispatch">
      <Nav current={section} />
      <main className="dp-main">
        {index === 0 && <Opening />}
        <section aria-labelledby={`h-${section.id}`} className="dp-section">
          {index !== 0 && <h1 className="dp-title">{TITLE}</h1>}
          <h2 id={`h-${section.id}`} className="dp-heading" ref={headingRef} tabIndex={-1}>
            {section.heading}
          </h2>
          <GoalTags section={section} />
          <p>
            <Draft />
            {section.draft}
          </p>
          <LaterInteraction section={section} />
          {section.channel && <ScanChannel key={section.id} {...section.channel} />}
          <SectionExtra section={section} />
        </section>
        <nav className="dp-pager" aria-label="Previous and next section">
          {prev ? <a href={`#/dispatch/${prev.id}`}>Previous: {prev.heading}</a> : <span />}
          {next && <a href={`#/dispatch/${next.id}`}>Next: {next.heading}</a>}
        </nav>
      </main>
    </div>
  )
}
