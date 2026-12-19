import { Ext, Link } from './Link'
import { Wire } from './Wire'
import { DataTable } from '../Table'

const PARCEL_SCANNED_V1 = [
  '{ "type": "record", "name": "ParcelScanned",',
  '  "fields": [',
  '    { "name": "parcelId",  "type": "string" },',
  '    { "name": "depot",     "type": "string" },',
  '    { "name": "scannedAt", "type": { "type": "long",',
  '                                     "logicalType": "timestamp-millis" } }',
  '  ] }',
]

const PARCEL_SCANNED_V2 = [
  '{ "type": "record", "name": "ParcelScanned",',
  '  "fields": [',
  '    { "name": "parcelId",  "type": "string" },',
  '    { "name": "depotId",   "type": "string" },',
  '    { "name": "scannedAt", "type": { "type": "long",',
  '                                     "logicalType": "timestamp-millis" } },',
  '    { "name": "scannerFirmware", "type": "string" }',
  '  ] }',
]

type CompatibilityResult = 'pass' | 'fail'

/** Avro rules as in Confluent’s summary: BACKWARD allows adding optional fields and removing fields; FORWARD adding fields and removing optional ones; FULL only optional ones. */
const CHANGES: {
  change: string
  backward: CompatibilityResult
  forward: CompatibilityResult
  full: CompatibilityResult
  why: string
}[] = [
  {
    change: 'Add scannerFirmware, no default',
    backward: 'fail',
    forward: 'pass',
    full: 'fail',
    why: 'A v2 reader of a v1 scan has no value for the field. An old reader ignores it.',
  },
  {
    change: 'Add scannerFirmware with default "unknown"',
    backward: 'pass',
    forward: 'pass',
    full: 'pass',
    why: 'The new reader fills old scans with the default.',
  },
  {
    change: 'Rename depot to depotId in place',
    backward: 'fail',
    forward: 'fail',
    full: 'fail',
    why: 'To Avro a rename is a removed field plus a new one without a default; neither side can fill the field it expects.',
  },
  {
    change: 'Add depotId with a default, keep depot',
    backward: 'pass',
    forward: 'pass',
    full: 'pass',
    why: 'Step 1 of a rename: producers write both fields for a while.',
  },
  {
    change: 'Later: remove depot (it has no default)',
    backward: 'pass',
    forward: 'fail',
    full: 'fail',
    why: 'Step 2: new readers ignore it, but an old reader would miss a required field.',
  },
]

const mark = (v: CompatibilityResult) => (v === 'pass' ? '✓ accepted' : '✗ rejected')

export function Schemas() {
  return (
    <>
      <p>
        Producers and consumers deploy on their own schedules, so every schema change is read by code that is either
        older or newer than the writer. Replay makes it harder: a log hands a consumer events written weeks ago, and an
        event store hands it events written years ago. A schema change must stay readable across time, not just across
        one deploy.
      </p>
      <p>
        The example: the scanner team wants <code>ParcelScanned</code> to carry the scanner’s firmware version, and to
        rename <code>depot</code> to <code>depotId</code> to match every other event.
      </p>
      <div className="schema-pair">
        <figure>
          <figcaption>
            <code>ParcelScanned</code> v1 (Avro)
          </figcaption>
          <Wire label="ParcelScanned v1" lines={PARCEL_SCANNED_V1} />
        </figure>
        <figure>
          <figcaption>
            <code>ParcelScanned</code> v2 as first proposed
          </figcaption>
          <Wire label="ParcelScanned v2 as first proposed" lines={PARCEL_SCANNED_V2} />
        </figure>
      </div>

      <h3 id="modes">Compatibility modes follow the upgrade order</h3>
      <dl className="terms">
        <div>
          <dt>BACKWARD</dt>
          <dd>
            A reader with the new schema can read data written with the previous one. You need it when consumers upgrade
            first. It is the default in Confluent Schema Registry.
          </dd>
        </div>
        <div>
          <dt>FORWARD</dt>
          <dd>A reader with the previous schema can read data written with the new one: producers upgrade first.</dd>
        </div>
        <div>
          <dt>FULL</dt>
          <dd>Both: either side may upgrade first.</dd>
        </div>
        <div>
          <dt>…_TRANSITIVE</dt>
          <dd>
            The same check against every earlier version, not only the last. A consumer that replays a month of scans
            reads all versions written in that month, so replay needs the transitive variant.
          </dd>
        </div>
      </dl>
      <DataTable
        caption="What a registry says about each Avro schema change"
        className="verdicts"
        columns={['Change', 'BACKWARD', 'FORWARD', 'FULL', 'Why']}
        rows={CHANGES.map((c) => ({
          key: c.change,
          header: c.change,
          cells: [
            ...[c.backward, c.forward, c.full].map((v, i) => (
              <span key={i} className={`verdict-cell is-${v}`}>
                {mark(v)}
              </span>
            )),
            c.why,
          ],
        }))}
      />
      <p>
        So a rename is two steps with a deploy in between, sometimes called expand and contract. Step 1 passes every
        mode. Step 2 passes BACKWARD, so it is safe to deploy once every reader has upgraded to the new schema; FORWARD
        and FULL reject it, because an old reader still requires <code>depot</code>. Even where it passes, it can lose
        data on replay: a reader without <code>depot</code> that replays a v1 scan gets the default in{' '}
        <code>depotId</code> and no depot. In a log that consumers replay, remove <code>depot</code> only once retention
        has dropped every event written without <code>depotId</code>; until then readers fall back to <code>depot</code>{' '}
        when <code>depotId</code> holds the default. Avro can also map a renamed field through an alias in the reader’s
        schema, but the <Ext href="https://avro.apache.org/docs/1.12.0/specification/">specification</Ext> makes alias
        support optional for implementations; check your registry before relying on it. Rules per change and mode:{' '}
        <Ext href="https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html">
          Confluent: schema evolution and compatibility
        </Ext>
        .
      </p>

      <h3 id="registry">Where the check happens</h3>
      <p>
        A registry stores every version of a schema and checks each new one against the mode before producers may use
        it. Confluent’s serializers then put the schema id in every message, by default in front of the payload; a
        consumer fetches that schema and resolves it against its own. That is how a v2 reader reads a v1 scan from a
        month ago.
      </p>
      <ul>
        <li>
          Beside the broker: Confluent Schema Registry or Apicurio for Kafka; AWS Glue Schema Registry for Kafka
          (including MSK) and Kinesis.
        </li>
        <li>
          Built in: Pulsar checks schemas per topic (FULL by default for Avro and JSON); Google Pub/Sub rejects a
          message that does not match the topic’s schema.
        </li>
        <li>
          Documentation only: the EventBridge schema registry discovers schemas from traffic and generates code, but
          does not reject events.
        </li>
        <li>
          None: SQS, Service Bus, RabbitMQ, NATS, Redis. The schema lives in code and contract documents such as{' '}
          <Ext href="https://www.asyncapi.com/docs/reference/specification/latest">AsyncAPI</Ext>, and the consumer must
          be tolerant on its own.
        </li>
      </ul>

      <h3 id="event-sourced">Old events in an event store</h3>
      <p>
        The parcel history keeps every <code>ParcelScanned</code> ever written, and rewriting history would defeat the
        point of keeping it. Three ways to live with old versions, from{' '}
        <Ext href="https://leanpub.com/esversioning/read">Greg Young’s book on versioning</Ext>:
      </p>
      <dl className="terms">
        <div>
          <dt>Upcasting</dt>
          <dd>
            When a stream is read, a function turns each v1 event into v2 (<code>depot</code> becomes{' '}
            <code>depotId</code>, <code>scannerFirmware</code> becomes <code>"unknown"</code>) before the code sees it.
            The stored events stay as written; the domain code knows only v2.
          </dd>
        </div>
        <div>
          <dt>A new event type</dt>
          <dd>
            Write <code>ParcelScannedV2</code> from now on and handle both types forever. Simple, but every projection
            carries both.
          </dd>
        </div>
        <div>
          <dt>Copy and transform</dt>
          <dd>
            Write a new stream with converted events and switch readers over. The last resort: the copy is a new
            history, and anything that referenced the old positions breaks.
          </dd>
        </div>
      </dl>
      <p>
        The same applies to read models built by replay (<Link to="four-patterns/cqrs">CQRS</Link>): the projection code
        must read every version still in the log or the store.
      </p>
    </>
  )
}
