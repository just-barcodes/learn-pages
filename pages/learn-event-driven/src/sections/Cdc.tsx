import type { ReactNode } from 'react'
import { DataTable } from '../Table'
import { Ext, Link } from './Link'
import { Wire } from './Wire'

/** The copy pipelines, from the table to the warehouse: each stage with a short note. */
const PIPELINES = [
  {
    id: 'kafka',
    name: 'With Kafka',
    stages: [
      ['shipments', 'Postgres table'],
      ['Write-ahead log', 'the database’s own log'],
      ['Debezium', 'Kafka Connect source connector'],
      ['parcels.public.shipments', 'Kafka topic, keyed by id'],
      ['Sink connector', 'Kafka Connect'],
      ['Warehouse', 'or data lake'],
    ],
  },
  {
    id: 'aws',
    name: 'On AWS',
    stages: [
      ['shipments', 'Postgres table'],
      ['Write-ahead log', 'the database’s own log'],
      ['AWS DMS', 'ongoing replication task'],
      ['Kinesis data stream', 'keyed by table by default'],
      ['Amazon Data Firehose', 'buffers, then delivers'],
      ['S3, Redshift', 'or Apache Iceberg tables'],
    ],
  },
] as const

const CHANGE_EVENT_LINES = [
  { comment: '# topic: parcels.public.shipments' },
  'key:   { "id": "P-4711" }',
  'value: {',
  '  "after":  { "id": "P-4711", "status": "DELIVERED", "depot_id": "BSL", "weight_g": 1200 },',
  { comment: '  // "before" left out here; see below' },
  '  "source": { "connector": "postgresql", "table": "shipments", "lsn": 24023128, "txId": 556 },',
  '  "op":     "u",',
  '  "ts_ms":  1797590527000',
  '}',
]

const ROW_CHANGE_VS_EVENT: [string, string, ReactNode][] = [
  [
    'Shape',
    'The table’s columns, as they are today.',
    'A contract the owning team designs: ParcelDelivered { parcelId, deliveredAt }.',
  ],
  [
    'Meaning',
    'Row updated, status is now DELIVERED. The reader infers what happened.',
    'Parcel delivered. The name says what happened.',
  ],
  [
    'Coupling',
    'Readers depend on the producer’s tables: rename a column and the field under the old name stops arriving, so code that reads it breaks.',
    'The producer can change its tables freely as long as it keeps publishing the event.',
  ],
  [
    'Order',
    'Per row (primary key) with Debezium; per table (schema.table) with DMS’s default unless parallel apply is on. None across tables.',
    'Per the key the producer chooses.',
  ],
  [
    'Rebuilding a copy',
    'A snapshot of the table, then the change stream from the snapshot’s position onwards.',
    'Replay of the retained log, if the broker keeps it long enough.',
  ],
  [
    'Deletes',
    'With Debezium, a delete record, then a tombstone (same key, null value) so Kafka’s log compaction (which keeps only the latest record per key) can drop the key.',
    'An event only if the domain has one, such as ParcelCancelled.',
  ],
  [
    'Schema changes',
    'Changes to the table’s structure reach every reader. Postgres logical decoding emits no DDL (schema statements such as ALTER TABLE), so readers see an added, renamed or retyped column only in the next row change.',
    <>
      Versioned on purpose, checked by a registry (<Link to="schemas">Changing an event’s shape</Link>).
    </>,
  ],
]

const SNOWPIPE_VS_STREAMING: [string, ReactNode, ReactNode][] = [
  [
    'What arrives',
    'Files in a stage: a location in cloud storage, such as an S3 bucket.',
    'Rows sent through an SDK or a REST API, with no files.',
  ],
  [
    'Who writes them',
    'Firehose delivering to S3, or a Kafka Connect S3 sink connector.',
    'The Snowflake Connector for Kafka, a Kafka Connect sink connector; Firehose’s Snowflake destination.',
  ],
  [
    'What starts the load',
    'A file-arrival notification from the storage service (auto-ingest), or a call to the Snowpipe REST API.',
    'No separate trigger: rows load as the client sends them.',
  ],
  [
    'Latency, as documented',
    'Each file typically loads within a minute after Snowpipe learns of it; not guaranteed.',
    'As low as 5 seconds from ingest until a row can be queried, depending on the workload.',
  ],
]

function Pipelines() {
  return (
    <figure className="board-figure" aria-labelledby="cdc-caption">
      <figcaption id="cdc-caption">The shipments table copied to the analytics warehouse</figcaption>
      {PIPELINES.map((p) => (
        <section key={p.id} className="flow" aria-label={p.name}>
          <p className="flow-name">{p.name}</p>
          {/* list-style: none drops the list role in some WebKit builds; role="list" keeps it. */}
          {/* oxlint-disable-next-line jsx-a11y/no-redundant-roles */}
          <ol className="pipeline" role="list">
            {p.stages.map(([name, note], i) => (
              <li key={name}>
                {i > 0 && (
                  <span className="pipeline-arrow" aria-hidden="true">
                    →
                  </span>
                )}
                <span className="flow-node pipeline-stage">
                  {name}
                  <span>{note}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </figure>
  )
}

export function Cdc() {
  return (
    <>
      <p>
        The data team wants the parcel service’s <code>shipments</code> table in the analytics warehouse: every column
        and every change, including changes no service publishes an event for. Change data capture (CDC) reads all of
        them from the place the database already records every committed write: its own log.
      </p>

      <h3 id="pipeline">From the database log to the warehouse</h3>
      <Pipelines />
      <p>
        <Ext href="https://debezium.io/documentation/reference/3.8/architecture.html">Debezium</Ext> usually runs as a
        source connector in <Ext href="https://kafka.apache.org/44/kafka-connect/overview/">Kafka Connect</Ext>, Kafka’s
        framework for copying data into and out of topics. Its Postgres connector reads the write-ahead log (WAL)
        through logical decoding, which turns WAL entries into row changes; its MySQL connector reads the binary log
        (binlog). On first start it takes a consistent snapshot of the table (records marked <code>"op": "r"</code>, for
        read), then streams every insert, update and delete from the point the snapshot was taken. Each table gets its
        own topic (for Postgres <code>prefix.schema.table</code>), and the record key is the row’s primary key. A sink
        connector reads the topic and writes the rows into the warehouse or data lake. One update to P-4711 arrives as
        what Debezium calls a change event; this page calls it a row change and keeps “event” for business facts:
      </p>
      <Wire label="A Debezium change event for the shipments table" lines={CHANGE_EVENT_LINES} />
      <p>
        An insert arrives with <code>"op": "c"</code> and a delete with <code>"op": "d"</code> and{' '}
        <code>"after": null</code>. By default Postgres gives the connector only the old row’s key columns, so in a
        delete’s <code>"before"</code> only the key has a value (<code>{'{ "id": "P-4711" }'}</code>), and an update’s
        carries at most the key: a reader learns which row changed or went, not what it held before. Setting{' '}
        <code>REPLICA IDENTITY FULL</code> on the table makes <code>"before"</code> carry the whole old row.
      </p>
      <p>
        On AWS, the{' '}
        <Ext href="https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html">
          ongoing replication of AWS Database Migration Service (DMS)
        </Ext>{' '}
        reads the same database logs and writes the changes to a{' '}
        <Ext href="https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Target.Kinesis.html">Kinesis data stream</Ext>{' '}
        (or to Kafka, or straight to S3 or Redshift).{' '}
        <Ext href="https://docs.aws.amazon.com/firehose/latest/dev/what-is-this-service.html">Amazon Data Firehose</Ext>{' '}
        reads the stream and delivers the records to S3, Redshift (loaded through S3) or Apache Iceberg tables, buffered
        by size or time, so the destination receives batches rather than one write per record. By default, DMS keys a
        table’s records by <code>schema.table</code>, which puts the whole table on one shard in order; with parallel
        apply (several threads writing to the target) the default is the primary key, which spreads the load and keeps
        order per row only (<Link to="ordering">Ordering and partitions</Link>).
      </p>

      <h3 id="snowflake">Into Snowflake</h3>
      <p>
        Take Snowflake as the warehouse. Both pipelines end in one of its two ways of loading continuously:{' '}
        <Ext href="https://docs.snowflake.com/en/user-guide/data-load-snowpipe-intro">Snowpipe</Ext> loads files, and{' '}
        <Ext href="https://docs.snowflake.com/en/user-guide/snowpipe-streaming/data-load-snowpipe-streaming-overview">
          Snowpipe Streaming
        </Ext>{' '}
        takes rows.
      </p>
      <DataTable
        caption="Two ways to load a Snowflake table continuously"
        columns={['Aspect', 'Snowpipe', 'Snowpipe Streaming']}
        rows={SNOWPIPE_VS_STREAMING.map(([aspect, snowpipe, streaming]) => ({
          key: aspect,
          header: aspect,
          cells: [snowpipe, streaming],
        }))}
      />
      <p>
        Firehose’s Snowflake destination is being retired: AWS{' '}
        <Ext href="https://docs.aws.amazon.com/firehose/latest/dev/firehose-snowflake-end-of-support.html">
          closes it to new customers from 14 January 2027 and ends support on 15 December 2027
        </Ext>
        , pointing to S3 with Snowpipe or to Snowpipe Streaming instead.
      </p>
      <p>
        Both ways only add rows. The{' '}
        <Ext href="https://docs.snowflake.com/en/user-guide/kafka-connector/how-the-connector-works">
          Snowflake Connector for Kafka
        </Ext>{' '}
        does not merge rows: it inserts each Kafka record as a new row, and stores a tombstone (the null-value record
        Debezium sends after a delete) as an empty JSON object, or skips it when set to ignore nulls. The table it fills
        from <code>parcels.public.shipments</code> holds one row per change to P-4711, not the parcel’s current state. A
        current copy needs a separate step in Snowflake that keeps only the latest change per id, ordered by position in
        the database log (<code>source.lsn</code> in Debezium’s Postgres record) rather than by arrival. Two common
        ways:
      </p>
      <ul>
        <li>
          A <Ext href="https://docs.snowflake.com/en/sql-reference/sql/merge">MERGE</Ext> into the copy that inserts,
          updates or deletes each row, run by a{' '}
          <Ext href="https://docs.snowflake.com/en/user-guide/tasks-intro">task</Ext> on a schedule or when a Snowflake{' '}
          <Ext href="https://docs.snowflake.com/en/user-guide/streams-intro">stream</Ext> on the change table has new
          rows. Deduplicate first: by default MERGE fails when several change rows would update the same existing id,
          and for a new id it inserts all of them.
        </li>
        <li>
          A <Ext href="https://docs.snowflake.com/en/user-guide/dynamic-tables-about">dynamic table</Ext> defined by a
          query over the change table that keeps the latest row per id and drops deleted rows; Snowflake tries to
          refresh it within a target lag you set.
        </li>
      </ul>

      <h3 id="not-events">Row changes are not business events</h3>
      <p>
        Both travel through the same log broker, but a row change copies storage and an event states a fact. They differ
        in what the reader can rely on:
      </p>
      <DataTable
        caption="A shipments row change against ParcelDelivered"
        columns={['Aspect', 'Row change (CDC)', 'Business event']}
        rows={ROW_CHANGE_VS_EVENT.map(([aspect, row, event]) => ({ key: aspect, header: aspect, cells: [row, event] }))}
      />
      <p>
        <Ext href="https://debezium.io/documentation/reference/3.8/connectors/postgresql.html">
          Debezium’s Postgres connector
        </Ext>{' '}
        snapshots first because Postgres purges old WAL segments, so the log never holds a table’s whole history. The
        same holds for the Kafka topic or Kinesis stream: once retention has expired older records, a new copy needs a
        new snapshot, unless a compacted Kafka topic has kept the latest record for every key and the reader only needs
        the table’s current rows.
      </p>

      <h3 id="outbox">CDC as the outbox relay</h3>
      <p>
        The relay of the transactional outbox from <Link to="delivery">Lost and duplicate messages</Link> can poll the
        table, or it can be a CDC connector pointed at that one table, whose rows are deliberate events. The parcel
        service writes a <code>ParcelDelivered</code> row to <code>outbox</code> in the transaction that marks the
        parcel delivered. The Debezium connector reads that table from the WAL, and its{' '}
        <Ext href="https://debezium.io/documentation/reference/3.8/transformations/outbox-event-router.html">
          outbox event router
        </Ext>{' '}
        (a Kafka Connect transform) turns each inserted row into an event, using the outbox table’s columns: the body
        from <code>payload</code>, the topic from <code>aggregatetype</code> (<code>outbox.event.parcel</code>), the key
        from <code>aggregateid</code>, and the event id as a header that consumers use to drop duplicates. Consumers see
        the contract, not the parcel service’s tables.
      </p>

      <h3 id="which">Which to use</h3>
      <ul>
        <li>
          <strong>CDC of the tables</strong> for copies that need the table’s own rows: a warehouse or data lake, a
          search index, a cache or a migration to a new database.
        </li>
        <li>
          <strong>Published events</strong>, directly or through an outbox, for other services that act on what
          happened. A service that reads another team’s CDC topic is coupled to that team’s tables.
        </li>
      </ul>
    </>
  )
}
