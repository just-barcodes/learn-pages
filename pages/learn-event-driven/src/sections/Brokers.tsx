import { BROKERS, DIMENSIONS, GROUPS, SHORT_NOTES } from '../brokers'
import { Ext, Link } from './Link'

export function Brokers() {
  return (
    <>
      <p>
        One sheet per broker, all in the same shape, grouped by model so neighbours can be compared. Each sheet ends
        with the parcel workload it would carry, if any; <Link to="choosing">Choosing for the parcel system</Link> puts
        them side by side. Values are as documented in December 2026 for the version shown.
      </p>
      <nav className="jump" aria-label="Brokers">
        {GROUPS.map((g) => (
          <p key={g.id}>
            <span className="jump-group">{g.heading}:</span>{' '}
            {BROKERS.filter((b) => b.group === g.id).map((b, i) => (
              <span key={b.id}>
                {i > 0 && ', '}
                <Link to={`brokers/${b.id}`}>{b.name}</Link>
              </span>
            ))}
          </p>
        ))}
      </nav>
      {GROUPS.map((g) => (
        <section key={g.id} aria-labelledby={`group-${g.id}`} className="broker-group">
          <h3 id={`group-${g.id}`}>{g.heading}</h3>
          <p>{g.intro}</p>
          {BROKERS.filter((b) => b.group === g.id).map((b) => (
            <article key={b.id} id={b.id} className="sheet" aria-labelledby={`sheet-${b.id}`}>
              <h4 id={`sheet-${b.id}`}>
                {b.name} <span className="sheet-version">{b.version}</span>
              </h4>
              <dl>
                {DIMENSIONS.map(([key, label]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{b.sheet[key]}</dd>
                  </div>
                ))}
                {b.recentChanges && (
                  <div>
                    <dt>Recent changes</dt>
                    <dd>{b.recentChanges}</dd>
                  </div>
                )}
              </dl>
              <p className="sheet-sources">
                Sources:{' '}
                {b.sources.map((s, i) => (
                  <span key={s.url}>
                    {i > 0 && ', '}
                    <Ext href={s.url}>{s.label}</Ext>
                  </span>
                ))}
              </p>
            </article>
          ))}
        </section>
      ))}
      <section aria-labelledby="short-notes" className="broker-group">
        <h3 id="short-notes">Cousins in one line</h3>
        <dl className="terms">
          {SHORT_NOTES.map((n) => (
            <div key={n.name}>
              <dt>
                <Ext href={n.url}>{n.name}</Ext>
              </dt>
              <dd>{n.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  )
}
