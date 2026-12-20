// Direction 1: the page reads like NiFi's canvas. One long scroll; the interaction is a column of
// processor boxes with NiFi's connection labels between them.
import '@fontsource/public-sans/400.css'
import '@fontsource/public-sans/600.css'
import '@fontsource/public-sans/700.css'
import '@fontsource/red-hat-mono/400.css'
import '@fontsource/red-hat-mono/500.css'
import './canvas.css'
import { AUDIENCE, LINK_DOWN_PREDICT, MODEL, SECTIONS, TITLE, VERSION, type Section } from '../content'
import { fmtBytes, fmtCount, PROCESSORS, processorStatus, SIMPLIFIES, summarize } from '../flow'
import { LinkDownControls, LinkDownVerdict } from '../LinkDownControls'
import { Draft, GoalList, GoalTags, LaterInteraction, QueueLabel, Scope, SectionExtra } from '../parts'
import { SiteMap } from '../SiteMap'
import { useLinkDown, type LinkDown } from '../useLinkDown'
import { useFocusOnChange, useRouteScroll } from '../useRouteScroll'

const sectionHref = (id: string) => `#/canvas/${id}`

function FlowCanvas({ sim }: { sim: LinkDown }) {
  const { state, config } = sim
  const status = processorStatus(state, config)
  const sum = summarize(state, config)
  return (
    <ol className="cv-flow" aria-label="site-14 collector flow">
      <li className="cv-folder">
        <span className="cv-folder-name">
          export folder <code>/data/lims/export</code>
        </span>
        <span>
          {fmtCount(sum.notListed)} files not listed yet; {fmtCount(sum.listedOnly)} listed, content still here
        </span>
      </li>
      {PROCESSORS.map((p, i) => {
        const st = status[i]
        const moved = state.moved[p.id]
        return (
          <li key={p.id} className="cv-step">
            <div className={`cv-proc ${st.scheduled ? '' : 'is-not-scheduled'}`}>
              <span className="cv-proc-name">{p.name}</span>
              <span className="cv-proc-type">{p.type}</span>
              <span className="cv-proc-status">{st.note}</span>
              <span className="cv-proc-stats">
                {p.id === 'publish' ? 'Sent' : 'Out'} {fmtCount(moved.count)} ({fmtBytes(moved.bytes)}) · 30 min
              </span>
            </div>
            {p.output && (
              <div className="cv-conn">
                <span className="cv-conn-rel">success</span>
                <QueueLabel conn={p.output} batches={state.queues[p.output]} config={config} />
              </div>
            )}
          </li>
        )
      })}
      <li className="cv-centre">
        to the centre: {fmtCount(state.sent.count)} FlowFiles sent ({fmtBytes(state.sent.bytes)})
        {sum.expired > 0 && (
          <span className="cv-expire">
            EXPIRE events on mapped: {fmtCount(sum.expired)} FlowFiles deleted before they were sent
          </span>
        )}
      </li>
    </ol>
  )
}

function LinkDownPanel() {
  const sim = useLinkDown('normal')
  return (
    <div className="cv-interaction">
      <p className="cv-predict">
        <Draft />
        <strong>Predict first.</strong> {LINK_DOWN_PREDICT}
      </p>
      <div className="cv-board">
        <FlowCanvas sim={sim} />
        <div className="cv-side">
          <LinkDownControls sim={sim} />
          <LinkDownVerdict sim={sim} className="cv-verdict" />
          <details className="cv-simplifies">
            <summary>Where this simulation simplifies</summary>
            <ul>
              {SIMPLIFIES.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </div>
  )
}

function SectionBody({ section }: { section: Section }) {
  return (
    <section id={section.id} className="cv-section" aria-labelledby={`${section.id}-h`}>
      <h2 id={`${section.id}-h`} tabIndex={-1}>
        <a href={sectionHref(section.id)}>{section.heading}</a>
      </h2>
      <GoalTags section={section} />
      <p>
        <Draft />
        {section.draft}
      </p>
      {section.interaction === 'A' && <LinkDownPanel />}
      {section.interaction && section.interaction !== 'A' && <LaterInteraction id={section.interaction} />}
      <SectionExtra section={section} sectionHref={sectionHref} />
    </section>
  )
}

export function Canvas({ subpath }: { subpath: string }) {
  useRouteScroll(subpath || null, subpath)
  useFocusOnChange(subpath ? `${subpath}-h` : null)
  const story = SECTIONS.filter((s) => !s.reference)
  const reference = SECTIONS.filter((s) => s.reference)
  return (
    <main className="dir-canvas">
      <header className="cv-head">
        <h1>{TITLE}</h1>
        <p className="cv-meta">
          <Draft />
          {AUDIENCE} {VERSION}
        </p>
        <p className="cv-model">
          <Draft />
          {MODEL}
        </p>
        <SiteMap highlight="all" variant="wide" />
        <div className="cv-frame">
          <div>
            <h2 className="cv-small-h">After this page you can</h2>
            <GoalList />
          </div>
          <div>
            <h2 className="cv-small-h">Scope</h2>
            <Scope />
          </div>
        </div>
      </header>
      <nav className="cv-jump" aria-label="On this page">
        <ul>
          {story.map((s) => (
            <li key={s.id}>
              <a href={sectionHref(s.id)}>{s.heading}</a>
            </li>
          ))}
        </ul>
        <span className="cv-jump-ref" id="cv-jump-ref">
          Reference
        </span>
        <ul aria-labelledby="cv-jump-ref">
          {reference.map((s) => (
            <li key={s.id}>
              <a href={sectionHref(s.id)}>{s.heading}</a>
            </li>
          ))}
        </ul>
      </nav>
      {story.map((s) => (
        <SectionBody key={s.id} section={s} />
      ))}
      <section className="cv-reference" aria-labelledby="cv-ref-label">
        <p className="cv-ref-label" id="cv-ref-label">
          Reference
        </p>
        {reference.map((s) => (
          <SectionBody key={s.id} section={s} />
        ))}
      </section>
    </main>
  )
}
