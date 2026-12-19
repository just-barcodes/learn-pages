// Direction 3: a stream browser. The guide scrolls as one document with a contents rail; the
// reference (fact sheets, comparison, sources) is its own route. The scan channel is a table of
// deliveries, the way an event store or Kafka UI lists records.
import '@fontsource/fira-sans/400.css'
import '@fontsource/fira-sans/600.css'
import '@fontsource/fira-mono/400.css'
import './ledger.css'
import type { ReactNode } from 'react'
import { ChannelControls, Verdict } from '../ChannelControls'
import {
  AUDIENCE,
  CHANNEL_HOME,
  GUIDE_SECTIONS as GUIDE,
  REFERENCE_SECTIONS as REFERENCE,
  SCOPE,
  TITLE,
  VERSION,
  type Section,
} from '../content'
import { keyOf, presetLabel, SCANS, showsOrderWarning, SIMPLIFIES } from '../channel'
import { Draft, GoalList, GoalTags, LaterInteraction, SectionExtra } from '../parts'
import { parcelClass } from '../scanLabel'
import { useChannel, type ChannelState } from '../useChannel'
import { useRouteScroll } from '../useRouteScroll'

function DeliveryTable({ state }: { state: ChannelState }) {
  const { config, result } = state
  const rows = result.lanes
    .flatMap((lane) => lane.deliveries.map((d) => ({ lane, d })))
    .sort((a, b) => a.d.slot - b.d.slot || a.lane.label.localeCompare(b.lane.label))
  const noted = result.lanes.filter((l) => l.note)
  return (
    <div className="lg-frame">
      <table className="lg-records">
        <caption>Deliveries, in processing order</caption>
        <thead>
          <tr>
            <th scope="col">Slot</th>
            <th scope="col">Consumer</th>
            {config.channel === 'log' && <th scope="col">Partition / offset</th>}
            {config.channel === 'log' && <th scope="col">Key</th>}
            <th scope="col">Scan</th>
            <th scope="col">Depot</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ lane, d }) => {
            const scan = SCANS[d.seq]
            return (
              <tr key={`${lane.id}-${d.seq}`} className={`${parcelClass(d.seq)} is-${d.status} lg-role-${lane.role}`}>
                <td className="num">{d.slot}</td>
                <td>{lane.label}</td>
                {config.channel === 'log' && (
                  <td className="num">
                    {d.partition ?? '-'} / {d.offset ?? '-'}
                  </td>
                )}
                {config.channel === 'log' && (
                  <td>
                    <span className="lg-key">{keyOf(scan, config.key) ?? 'null'}</span>
                  </td>
                )}
                <td className="num">#{scan.step}</td>
                <td>{scan.depot}</td>
                <td>
                  {d.status}
                  {showsOrderWarning(result, lane, d) && <span className="lg-unordered">, order not guaranteed</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {noted.length > 0 && (
        <ul className="lg-lane-notes">
          {noted.map((l) => (
            <li key={l.id}>
              <strong>{l.label}</strong>: {l.note}
            </li>
          ))}
        </ul>
      )}
      {result.partitions.length > 0 && (
        <p className="lg-parts">
          {result.partitions.map((p) => (
            <span key={p.index}>
              scans-{p.index}: <b>{p.entries.length}</b>
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

function ScanChannel({ state }: { state: ChannelState }) {
  return (
    <div className="lg-interaction">
      <p className="lg-predict">
        <Draft />
        Predict first: {CHANNEL_HOME.channel.predict} The channel starts on “{presetLabel(CHANNEL_HOME.channel.preset)}
        ”.
      </p>
      <ChannelControls state={state} />
      <Verdict state={state} className="lg-verdict" />
      <DeliveryTable state={state} />
      <p className="lg-simplify">{SIMPLIFIES}</p>
    </div>
  )
}

function Contents({ reference }: { reference: boolean }) {
  return (
    <nav className="lg-rail" aria-label="Contents">
      <a href="#/ledger" aria-current={reference ? undefined : 'page'} className="lg-part">
        Guide
      </a>
      {!reference && (
        <ol>
          {GUIDE.map((s) => (
            <li key={s.id}>
              <a href={`#/ledger/${s.id}`}>{s.heading}</a>
            </li>
          ))}
        </ol>
      )}
      <a href="#/ledger/reference" aria-current={reference ? 'page' : undefined} className="lg-part">
        Reference
      </a>
      {reference && (
        <ol>
          {REFERENCE.map((s) => (
            <li key={s.id}>
              <a href={`#/ledger/reference/${s.id}`}>{s.heading}</a>
            </li>
          ))}
        </ol>
      )}
    </nav>
  )
}

function SectionBlock({ section, children }: { section: Section; children?: ReactNode }) {
  return (
    <section id={section.id} className="lg-section" aria-labelledby={`h-${section.id}`}>
      <h2 id={`h-${section.id}`}>{section.heading}</h2>
      <GoalTags section={section} />
      <p>
        <Draft />
        {section.draft}
      </p>
      <LaterInteraction section={section} />
      {children}
      <SectionExtra section={section} />
    </section>
  )
}

export function Ledger({ subpath }: { subpath: string }) {
  // Held here, not in ScanChannel, so the channel keeps its settings while the reader visits the reference.
  const state = useChannel(CHANNEL_HOME.channel.preset)
  // Routes: #/ledger[/<guide section>] and #/ledger/reference[/<reference section>].
  const [first, referenceId = ''] = subpath.split('/')
  const reference = first === 'reference'
  const target = reference ? referenceId : first
  // The hash also holds the route, so scroll to the section by hand.
  useRouteScroll(target || null, subpath)
  return (
    <div className="dir-ledger">
      <Contents reference={reference} />
      <main className="lg-main">
        <header className="lg-head">
          <h1>{TITLE}</h1>
          <p className="lg-meta">
            <Draft />
            {AUDIENCE}
          </p>
          <p className="lg-meta">
            <Draft />
            {VERSION}
          </p>
          {!reference && (
            <div className="lg-open">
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
          )}
        </header>
        {(reference ? REFERENCE : GUIDE).map((s) => (
          <SectionBlock key={s.id} section={s}>
            {s === CHANNEL_HOME && <ScanChannel state={state} />}
            {s.channel && s !== CHANNEL_HOME && (
              <p className="lg-backref">
                <Draft />
                Predict first: {s.channel.predict} Then pick “{presetLabel(s.channel.preset)}” in the scan channel under
                “{CHANNEL_HOME.heading}”.
              </p>
            )}
          </SectionBlock>
        ))}
      </main>
    </div>
  )
}
