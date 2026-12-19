// Direction 1: the page reads like a log viewer. One long scroll; partitions and consumers are
// horizontal lanes with offsets running left to right.
import '@fontsource/geist-sans/400.css'
import '@fontsource/geist-sans/600.css'
import '@fontsource/geist-mono/400.css'
import './lanes.css'
import { useState } from 'react'
import { presetLabel, SCANS, showsOrderWarning, SIMPLIFIES } from '../channel'
import { ChannelControls, Verdict } from '../ChannelControls'
import { AUDIENCE, CHANNEL_HOME, SCOPE, SECTIONS, TITLE, VERSION } from '../content'
import { headersFor } from '../headers'
import { Draft, GoalList, GoalTags, LaterInteraction, SectionExtra } from '../parts'
import { parcelClass, scanLabel } from '../scanLabel'
import { useChannel, type ChannelState } from '../useChannel'
import { useRouteScroll } from '../useRouteScroll'

const SLOTS = SCANS.length

function LaneView({ state }: { state: ChannelState }) {
  const { config, result } = state
  const [picked, setPicked] = useState<{ lane: string; seq: number } | null>(null)
  const pickedLane = result.lanes.find((l) => l.id === picked?.lane)
  const pickedDelivery = pickedLane?.deliveries.find((d) => d.seq === picked?.seq)
  return (
    <section className="ln-canvas" aria-label="Scan channel lanes">
      <div className="ln-row ln-row--producer">
        <span className="ln-name">scanners</span>
        <ol className="ln-cells">
          {SCANS.map((s) => (
            <li key={s.seq} className={parcelClass(s.seq)}>
              {scanLabel(s.seq)}
            </li>
          ))}
        </ol>
      </div>
      {result.partitions.map((p) => (
        <div key={p.index} className="ln-row ln-row--partition">
          <span className="ln-name">
            scans-{p.index}
            <small>{p.entries.length} records</small>
          </span>
          <ol className="ln-cells">
            {p.entries.map((e) => (
              <li key={e.seq} className={parcelClass(e.seq)}>
                <span className="ln-offset">{e.offset}</span>
                {scanLabel(e.seq)}
              </li>
            ))}
          </ol>
        </div>
      ))}
      {config.channel !== 'log' && (
        <div className="ln-row ln-row--partition">
          <span className="ln-name">{config.channel === 'queue' ? 'scans queue' : 'scans.> subject'}</span>
          <p className="ln-note">
            {config.channel === 'queue'
              ? 'One queue, no partitions; a message is deleted once a worker acknowledges it.'
              : 'Published to whoever is subscribed right now; nothing is stored.'}
          </p>
        </div>
      )}
      {result.lanes.map((lane) => (
        <div key={lane.id} className={`ln-row ln-row--${lane.role}`}>
          <span className="ln-name">
            {lane.label}
            {lane.partitions.length > 0 && lane.role === 'notifications' && (
              <small>owns {lane.partitions.map((p) => `scans-${p}`).join(', ')}</small>
            )}
            {result.idle.includes(lane.id) && <small className="ln-idle">idle</small>}
          </span>
          <ol className="ln-cells ln-cells--slots" style={{ gridTemplateColumns: `repeat(${SLOTS}, 7.5rem)` }}>
            {lane.deliveries.map((d) => (
              <li key={d.seq} className={`${parcelClass(d.seq)} is-${d.status}`} style={{ gridColumn: d.slot + 1 }}>
                <button
                  type="button"
                  aria-pressed={picked?.lane === lane.id && picked.seq === d.seq}
                  onClick={() => setPicked({ lane: lane.id, seq: d.seq })}
                >
                  {scanLabel(d.seq)}
                  <span className="visually-hidden"> delivered to {lane.label}</span>
                  {d.status !== 'ok' && <span className="ln-status">{d.status}</span>}
                  {showsOrderWarning(result, lane, d) && <span className="ln-status">order not guaranteed</span>}
                </button>
              </li>
            ))}
          </ol>
          {lane.note && <p className="ln-note">{lane.note}</p>}
        </div>
      ))}
      <div className="ln-inspector" aria-live="polite">
        {pickedDelivery ? (
          <>
            <span className="ln-name">{pickedLane?.label} received</span>
            <dl>
              {headersFor(config, pickedDelivery).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <span className="ln-name">Select a delivered scan to see its record fields and headers.</span>
        )}
      </div>
    </section>
  )
}

export function Lanes({ subpath }: { subpath: string }) {
  const state = useChannel(CHANNEL_HOME.channel.preset)
  // Section links are #/lanes/<section>; the hash also holds the route, so scroll by hand.
  useRouteScroll(subpath || null, subpath)
  return (
    <main className="dir-lanes">
      <header className="ln-head">
        <h1>{TITLE}</h1>
        <p className="ln-meta">
          <Draft />
          {AUDIENCE}
        </p>
        <p className="ln-meta">
          <Draft />
          {VERSION}
        </p>
        <div className="ln-open">
          <section aria-labelledby="ln-goals">
            <h2 id="ln-goals">After this page you can</h2>
            <GoalList />
          </section>
          <section aria-labelledby="ln-scope">
            <h2 id="ln-scope">Scope</h2>
            <p>
              <Draft />
              {SCOPE}
            </p>
          </section>
        </div>
        <nav className="ln-toc" aria-label="Sections">
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#/lanes/${s.id}`}>{s.heading}</a>
              </li>
            ))}
          </ol>
        </nav>
      </header>
      {SECTIONS.map((s, i) => (
        <section key={s.id} id={s.id} className="ln-section" aria-labelledby={`h-${s.id}`}>
          <h2 id={`h-${s.id}`}>
            <span className="ln-section-num">{String(i).padStart(2, '0')}</span>
            {s.heading}
          </h2>
          <GoalTags section={s} />
          <p>
            <Draft />
            {s.draft}
          </p>
          <LaterInteraction section={s} />
          {s === CHANNEL_HOME && (
            <div className="ln-interaction">
              <h3>Scan channel</h3>
              <p className="ln-predict">
                <Draft />
                Predict first: {CHANNEL_HOME.channel.predict} The channel starts on “
                {presetLabel(CHANNEL_HOME.channel.preset)}”.
              </p>
              <ChannelControls state={state} />
              <LaneView state={state} />
              <Verdict state={state} className="ln-verdict" />
              <p className="ln-simplify">{SIMPLIFIES}</p>
            </div>
          )}
          {s.channel && s !== CHANNEL_HOME && (
            <p className="ln-backref">
              <Draft />
              Predict first: {s.channel.predict} Then pick “{presetLabel(s.channel.preset)}” in the scan channel under “
              {CHANNEL_HOME.heading}”.
            </p>
          )}
          <SectionExtra section={s} />
        </section>
      ))}
    </main>
  )
}
