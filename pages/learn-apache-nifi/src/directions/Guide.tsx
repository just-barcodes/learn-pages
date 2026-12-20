// Direction 2: a guide with the site-to-centre flow pinned as a map. One section per view; the map
// highlights the part the section is about. The look borrows from NiFi's Summary and provenance tables.
import '@fontsource/chivo/400.css'
import '@fontsource/chivo/600.css'
import '@fontsource/chivo/700.css'
import '@fontsource/chivo-mono/400.css'
import '@fontsource/chivo-mono/500.css'
import './guide.css'
import { AUDIENCE, LINK_DOWN_PREDICT, MAP_PART_LABEL, MODEL, SECTIONS, TITLE, VERSION } from '../content'
import { CONNECTIONS, fmtBytes, fmtCount, PROCESSORS, processorStatus, SIMPLIFIES, summarize } from '../flow'
import { LinkDownControls, LinkDownVerdict } from '../LinkDownControls'
import { Draft, GoalList, GoalTags, LaterInteraction, QueueLabel, Scope, SectionExtra, TableFrame } from '../parts'
import { SiteMap } from '../SiteMap'
import { useLinkDown, type LinkDown } from '../useLinkDown'
import { useFocusOnChange, useRouteScroll } from '../useRouteScroll'
import { useState } from 'react'

/** The pinned map starts open on wide screens and collapsed to one line on a phone. */
const WIDE = '(min-width: 900px)'

function SummaryTables({ sim }: { sim: LinkDown }) {
  const { state, config } = sim
  const status = processorStatus(state, config)
  const sum = summarize(state, config)
  return (
    <div className="gd-summary">
      <TableFrame label="Processors">
        <table>
          <caption>Processors</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Scheduling</th>
              <th scope="col" className="num">
                Out / 30 min
              </th>
              <th scope="col">Type</th>
            </tr>
          </thead>
          <tbody>
            {PROCESSORS.map((p, i) => (
              <tr key={p.id} className={status[i].scheduled ? '' : 'is-not-scheduled'}>
                <th scope="row">{p.name}</th>
                <td>{status[i].note}</td>
                <td className="num">
                  {fmtCount(state.moved[p.id].count)} ({fmtBytes(state.moved[p.id].bytes)})
                </td>
                <td>
                  <code>{p.type}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <div className="gd-conns">
        <p className="gd-folder">
          Export folder <code>/data/lims/export</code>: {fmtCount(sum.notListed)} files not listed yet,{' '}
          {fmtCount(sum.listedOnly)} listed with their content still there.
        </p>
        {CONNECTIONS.map((c) => (
          <QueueLabel key={c} conn={c} batches={state.queues[c]} config={config} />
        ))}
        <p className="gd-folder">
          Sent to the centre: {fmtCount(state.sent.count)} FlowFiles ({fmtBytes(state.sent.bytes)}). On the site NiFi’s
          disk: {fmtBytes(sum.onSiteDisk.bytes)}.
        </p>
        {sum.expired > 0 && (
          <p className="gd-folder gd-expire">
            EXPIRE events on mapped: {fmtCount(sum.expired)} FlowFiles deleted before they were sent.
          </p>
        )}
      </div>
    </div>
  )
}

function LinkDownPanel() {
  const sim = useLinkDown('normal')
  return (
    <div className="gd-interaction">
      <p className="gd-predict">
        <Draft />
        <strong>Predict first.</strong> {LINK_DOWN_PREDICT}
      </p>
      <LinkDownControls sim={sim} />
      <LinkDownVerdict sim={sim} className="gd-verdict" />
      <SummaryTables sim={sim} />
      <details className="gd-simplifies">
        <summary>Where this simulation simplifies</summary>
        <ul>
          {SIMPLIFIES.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </details>
    </div>
  )
}

function Opening() {
  return (
    <div className="gd-opening">
      <p className="gd-meta">
        <Draft />
        {AUDIENCE} {VERSION}
      </p>
      <p className="gd-model">
        <Draft />
        {MODEL}
      </p>
      <h3>After this page you can</h3>
      <GoalList />
      <h3>Scope</h3>
      <Scope />
    </div>
  )
}

export function Guide({ subpath }: { subpath: string }) {
  const index = Math.max(
    0,
    SECTIONS.findIndex((s) => s.id === subpath),
  )
  const section = SECTIONS[index]
  const prev = SECTIONS[index - 1]
  const next = SECTIONS[index + 1]
  useRouteScroll(null, section.id)
  useFocusOnChange(`${section.id}-h`)
  const [mapOpen] = useState(() => window.matchMedia(WIDE).matches)
  const navList = (reference: boolean) => (
    <ul aria-labelledby={reference ? 'gd-nav-ref' : 'gd-nav-guide'}>
      {SECTIONS.filter((s) => !!s.reference === reference).map((s) => (
        <li key={s.id}>
          <a href={`#/guide/${s.id}`} aria-current={s === section ? 'page' : undefined}>
            {s.heading}
          </a>
        </li>
      ))}
    </ul>
  )
  return (
    <div className="dir-guide">
      <header className="gd-top">
        <h1>{TITLE}</h1>
      </header>
      <div className="gd-layout">
        <aside className="gd-rail">
          <details className="gd-mapbox" open={mapOpen}>
            <summary>
              Flow map: <span className="gd-mapbox-part">{MAP_PART_LABEL[section.map]}</span>
            </summary>
            <SiteMap highlight={section.map} variant="rail" />
          </details>
          <details className="gd-navbox" open={mapOpen}>
            <summary>Sections</summary>
            <nav className="gd-nav" aria-label="Sections">
              <span className="gd-nav-label" id="gd-nav-guide">
                Guide
              </span>
              {navList(false)}
              <span className="gd-nav-label" id="gd-nav-ref">
                Reference
              </span>
              {navList(true)}
            </nav>
          </details>
        </aside>
        <main className="gd-main">
          <article id={section.id} aria-labelledby={`${section.id}-h`}>
            <h2 id={`${section.id}-h`} tabIndex={-1}>
              {section.heading}
            </h2>
            <GoalTags section={section} />
            {index === 0 && <Opening />}
            <p>
              <Draft />
              {section.draft}
            </p>
            {section.interaction === 'A' && <LinkDownPanel />}
            {section.interaction && section.interaction !== 'A' && <LaterInteraction id={section.interaction} />}
            <SectionExtra section={section} sectionHref={(id) => `#/guide/${id}`} />
          </article>
          <nav className="gd-pager" aria-label="Previous and next section">
            {prev ? (
              <a href={`#/guide/${prev.id}`}>
                <span aria-hidden="true">← </span>
                {prev.heading}
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a href={`#/guide/${next.id}`}>
                {next.heading}
                <span aria-hidden="true"> →</span>
              </a>
            )}
          </nav>
        </main>
      </div>
    </div>
  )
}
