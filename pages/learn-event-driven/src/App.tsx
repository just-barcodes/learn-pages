// The page: a dispatch board. One section per URL (#/<section>, or #/<section>/<anchor> to land on
// a heading or fact sheet inside it), the guide and the reference listed apart in the navigation.
import { useEffect, useRef, useState } from 'react'
import { AUDIENCE, GOALS, TITLE, VERSIONS } from './meta'
import { parseRoute, type Route } from './route'
import { SECTIONS, type Section } from './sections'
import { useTheme, type Theme } from './useTheme'

const IDS = SECTIONS.map((s) => s.id)
const GUIDE = SECTIONS.filter((s) => !s.isReference)
const REFERENCE = SECTIONS.filter((s) => s.isReference)

const readRoute = () => parseRoute(window.location.hash, IDS)

function Opening() {
  return (
    <header className="opening">
      <h1>{TITLE}</h1>
      <p className="lead">
        Services can call each other directly, or send messages that a <a href="#/why-messages/messages">broker</a>{' '}
        delivers (and usually stores). This page follows one parcel company from direct calls to messages: why messaging
        helps, what it costs, and how the brokers differ.
      </p>
      <p className="meta">For: {AUDIENCE}</p>
      <p className="meta">{VERSIONS}</p>
      <div className="opening-grid">
        <div>
          <h2 id="goals">After this page you can</h2>
          <ol className="goals">
            {GOALS.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ol>
        </div>
        <div>
          <h2>Scope</h2>
          <p>
            In: why services use messages, what messages mean, the patterns built on them, queues, logs and pub/sub,
            ordering, delivery guarantees, failures, schema evolution, sagas and streaming a database’s changes (change
            data capture), then Kafka, RabbitMQ, NATS, KurrentDB, the AWS services, Azure Service Bus, Google Pub/Sub,
            Redis and Pulsar.
          </p>
          <p>
            Out: installation and operations, client code beyond short snippets, pricing, stream processing frameworks
            (Flink, Kafka Streams, Spark) and throughput benchmarks.{' '}
            <a href="#/sources/left-out">Where to read about them</a>.
          </p>
        </div>
      </div>
    </header>
  )
}

function Nav({ current, theme, onToggleTheme }: { current: Section; theme: Theme; onToggleTheme: () => void }) {
  const list = (sections: Section[]) =>
    sections.map((s) => (
      <li key={s.id}>
        <a href={`#/${s.id}`} aria-current={s.id === current.id ? 'page' : undefined}>
          {s.heading}
        </a>
      </li>
    ))
  return (
    <nav className="nav" aria-label="Sections">
      <button type="button" className="theme-switch" onClick={onToggleTheme}>
        {theme === 'dark' ? 'Light theme' : 'Dark theme'}
      </button>
      <h2>Guide</h2>
      <ul>{list(GUIDE)}</ul>
      <h2>Reference</h2>
      <ul>{list(REFERENCE)}</ul>
    </nav>
  )
}

/** Scrolls to the anchor, or to the top, whenever the route changes. */
function useRouteScroll(route: Route) {
  useEffect(() => {
    const target = route.anchor ? document.getElementById(route.anchor) : null
    if (target) target.scrollIntoView()
    else window.scrollTo(0, 0)
    // The section is a dependency on purpose: moving between two sections without an anchor must still scroll to the top.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [route.sectionId, route.anchor])
}

export function App() {
  const [route, setRoute] = useState<Route>(readRoute)
  const { theme, toggle } = useTheme()

  useEffect(() => {
    const onHash = () => setRoute(readRoute())
    window.addEventListener('hashchange', onHash)
    // The hash may have changed between the first render and this subscription.
    onHash()
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useRouteScroll(route)

  const index = IDS.indexOf(route.sectionId)
  const section = SECTIONS[index]
  const prev = SECTIONS[index - 1]
  const next = SECTIONS[index + 1]
  const { Body } = section

  // After a section change, move focus to its heading so keyboard and screen reader users land on it.
  const headingRef = useRef<HTMLHeadingElement>(null)
  const shownSection = useRef<string | null>(null)
  useEffect(() => {
    if (shownSection.current !== null && shownSection.current !== section.id) {
      headingRef.current?.focus({ preventScroll: true })
    }
    shownSection.current = section.id
  }, [section.id])

  useEffect(() => {
    document.title = index === 0 ? TITLE : `${section.heading} · ${TITLE}`
  }, [index, section.heading])

  return (
    <div className="board">
      <Nav current={section} theme={theme} onToggleTheme={toggle} />
      <main className="main">
        {index === 0 && <Opening />}
        <section aria-labelledby={`h-${section.id}`} className="section">
          {index !== 0 && <h1 className="page-title">{TITLE}</h1>}
          <h2 id={`h-${section.id}`} className="section-heading" ref={headingRef} tabIndex={-1}>
            {section.heading}
          </h2>
          <Body />
        </section>
        <nav className="pager" aria-label="Previous and next section">
          {prev ? <a href={`#/${prev.id}`}>Previous: {prev.heading}</a> : <span />}
          {next && <a href={`#/${next.id}`}>Next: {next.heading}</a>}
        </nav>
      </main>
    </div>
  )
}
