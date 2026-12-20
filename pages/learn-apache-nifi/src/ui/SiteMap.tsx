/** The site-to-lakehouse flow the whole page follows, with the four parts of NiFi's model named on it. */
export function SiteMap() {
  return (
    <figure className="map" aria-labelledby="map-cap">
      <div className="map-row">
        <div className="map-stage">
          <span className="map-title">site-14 systems</span>
          <span className="map-items">MES · LIMS · historian · ERP · file drops</span>
          <span className="map-note">all but the ERP go through the site NiFi</span>
        </div>
        <span className="map-arrow" aria-hidden="true" />
        <div className="map-stage map-nifi">
          <span className="map-title">site-14 NiFi</span>
          <ol className="map-processors" aria-label="Processors">
            <li>ListFile</li>
            <li>FetchFile</li>
            <li>CryptographicHashContent</li>
            <li>JoltTransformRecord</li>
            <li>PublishKafka</li>
          </ol>
          <span className="map-note">connections between them are queues on local disk</span>
          <span className="map-note">
            raw files too large for a Kafka message go straight to the lakehouse’s object storage (
            <code>raw/site-14/</code>), with a reference sent to Kafka
          </span>
          <ul className="map-repos" aria-label="Repositories">
            <li>FlowFile repository</li>
            <li>content repository</li>
            <li>provenance repository</li>
          </ul>
        </div>
        <span className="map-arrow map-wan">WAN</span>
        <div className="map-stage">
          <span className="map-title">central Kafka</span>
          <span className="map-items">
            topics: raw, reference (files too large for a message), common-model, ERP change
          </span>
        </div>
        <span className="map-arrow" aria-hidden="true" />
        <div className="map-stage map-nifi">
          <span className="map-title">central NiFi cluster</span>
          <span className="map-items">node-1 · node-2 · node-3, same flow, own repositories each</span>
        </div>
        <span className="map-arrow" aria-hidden="true" />
        <div className="map-stage">
          <span className="map-title">lakehouse</span>
          <span className="map-items">
            <code>raw/</code> files · standardized tables · ERP changelog table
          </span>
        </div>
        <div className="map-bypass">
          <span>site-14 ERP database</span>
          <span className="map-wan">
            WAN, read by Debezium<span aria-hidden="true"> →</span>
          </span>
          <span>Kafka Connect beside central Kafka, into the ERP change topics</span>
        </div>
      </div>
      <figcaption id="map-cap" className="map-ff">
        <span>
          Each site runs the same flow; twenty site NiFis publish to central Kafka, Debezium adds the ERP changes, and
          one central cluster reads from it. One <strong>FlowFile</strong> on its way:
        </span>
        <span className="ff-attrs">
          attributes <code>filename=QC_RESULTS_B2412-07.csv</code> <code>site.id=14</code>{' '}
          <code>content_SHA-256=9f2c41d0…</code>
        </span>
        <span className="ff-content">content → 48 KB in the content repository</span>
      </figcaption>
    </figure>
  )
}
