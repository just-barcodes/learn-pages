import { Draft } from './parts'
import type { MapPart } from './content'
import { PROCESSORS } from './flow'

/** The site processors before the send; PublishKafka is drawn as its own part. */
const COLLECTION_PROCESSORS = PROCESSORS.filter((p) => p.id !== 'publish').map((p) => p.type)

/**
 * The site-to-centre flow from section 1. `wide` is the full diagram at the top of the page;
 * `rail` is the pinned map of the guide. Parts outside the highlight are dimmed, and the highlighted
 * parts carry a marker, so the highlight does not depend on colour.
 */
export function SiteMap({ highlight, variant }: { highlight: MapPart; variant: 'wide' | 'rail' }) {
  const on = (part: MapPart) => (highlight === 'all' || highlight === part ? 'is-on' : 'is-off')
  const mark = (part: MapPart) =>
    highlight !== 'all' && highlight === part ? (
      <span className="map-mark">
        <span aria-hidden="true">▸ </span>this section
      </span>
    ) : null
  return (
    <figure className={`map map--${variant}`} aria-label="Data flow from a site to the lakehouse">
      <div className="map-stage map-sources">
        <span className="map-title">site-14 systems</span>
        <span className="map-items">MES · LIMS · historian · ERP · file drops</span>
      </div>
      <span className="map-arrow" aria-hidden="true" />
      <div className="map-stage map-site">
        <span className="map-title">site-14 NiFi</span>
        <div className={`map-part ${on('site')}`}>
          {mark('site')}
          <ol className="map-processors">
            {COLLECTION_PROCESSORS.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
          <span className="map-note">queues buffer on local disk</span>
        </div>
        <div className={`map-part ${on('send')}`}>
          {mark('send')}
          <ol className="map-processors">
            <li>PublishKafka</li>
          </ol>
        </div>
        <div className="map-repos">
          <span className={`map-part ${on('site')}`}>FlowFile repo</span>
          <span className={`map-part ${on('site')}`}>content repo</span>
          <span className={`map-part ${on('provenance')}`}>
            {mark('provenance')}
            provenance repo
          </span>
        </div>
        <div className={`map-part map-params ${on('params')}`}>
          {mark('params')}
          parameter context <code>site-14</code>
        </div>
      </div>
      <span className={`map-arrow map-wan ${on('send')}`}>
        <span>WAN</span>
      </span>
      <div className={`map-stage map-part ${on('cluster')}`}>
        {mark('cluster')}
        <span className="map-title">central NiFi cluster</span>
        <span className="map-items">node-1 (primary) · node-2 · node-3</span>
      </div>
      <span className="map-arrow" aria-hidden="true" />
      <div className="map-stage map-lake">
        <span className="map-title">lakehouse</span>
        <span className="map-items">
          <code>raw/</code> · <code>standardized/</code>
        </span>
      </div>
      {variant === 'wide' && (
        <figcaption className="map-flowfile">
          <span className="map-title">
            <Draft />
            One FlowFile on its way
          </span>
          <span>
            <strong>FlowFile</strong> moves from <strong>processor</strong> to <strong>processor</strong> through a{' '}
            <strong>connection</strong> (a queue); the <strong>repositories</strong> keep it on disk.
          </span>
          <span className="ff-attrs">
            attributes <code>filename=QC_RESULTS_B2412-07.csv</code> <code>site.id=14</code>{' '}
            <code>content.sha256=9f2c…</code>
          </span>
          <span className="ff-content">content → claim in the content repository</span>
        </figcaption>
      )}
    </figure>
  )
}
