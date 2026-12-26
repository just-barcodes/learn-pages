import { Section } from '../ui/Section'
import { TableFrame } from '../ui/TableFrame'

const COLS = ['NiFi 2.13', 'Kafka Connect (Kafka 4.4)', 'Airflow 3.4', 'Airbyte', 'Flink CDC 3.7', 'AWS Glue']

const ROWS: [string, ...string[]][] = [
  [
    'Model',
    'Dataflow: a running graph of processors and queues',
    'Connector framework between Kafka and other systems',
    'Orchestrator of tasks (Dags)',
    'Connector platform that syncs sources into destinations',
    'Streaming change data capture pipelines on Flink',
    'Serverless Spark ETL jobs with a data catalog',
  ],
  [
    'Data passes through it',
    'Yes, and waits on its disks',
    'Yes, not stored; Kafka is the buffer',
    'No; tasks move it elsewhere and XComs carry small values only',
    'Yes, streamed between connectors',
    'Yes, with state in Flink checkpoints',
    'Yes, inside Spark jobs',
  ],
  [
    'Trigger',
    'Always on; timer or CRON per processor',
    'Always on',
    'Schedules, assets, events, manual',
    'Schedule or manual sync',
    'Always on',
    'Schedule, another job’s completion or an event, or a streaming job',
  ],
  [
    'Transform',
    'Processors, records with SQL, Jolt, scripts',
    'Single message transforms',
    'Anything a task runs',
    'After loading (for example dbt)',
    'YAML routes and transforms, Flink SQL',
    'Spark code or the visual editor',
  ],
  [
    'State',
    'Three repositories on each node',
    'Kafka topics (offsets, configs, status)',
    'Metadata database',
    'Sync state per connection',
    'Flink checkpoints',
    'Job bookmarks, Data Catalog',
  ],
  [
    'Delivery',
    'At least once; exactly once Kafka to Kafka with transactions',
    'At least once; exactly once for sinks that support it and for sources with exactly.once.source.support',
    'Task retries; idempotency is the task’s job',
    'Checkpointed, resumable syncs; Append + Deduped removes duplicates by primary key',
    'Exactly once with checkpoints, if the sink supports it',
    'Job retries; bookmarks skip processed data',
  ],
  [
    'Lineage',
    'Per-FlowFile provenance and replay',
    'None built in',
    'Run history per task',
    'Sync logs',
    'None built in (Flink metrics only)',
    'Job runs, Data Catalog',
  ],
  [
    'Fits',
    'Many protocols and formats, files, sites and edges, routing in flight, a record of each delivery',
    'Moving data into or out of Kafka at scale, including change data capture (Debezium)',
    'Scheduled multi-step batch work with dependencies and reruns',
    'SaaS and database replication into a warehouse',
    'Continuous database replication into a lake or warehouse',
    'Batch ETL on AWS',
  ],
  [
    'Does not fit',
    'Joins and windows over streams, heavy analytics, scheduling batch jobs',
    'No Kafka in the picture, routing on content across many protocols',
    'Streaming, carrying large data itself',
    'Low-latency streams, protocol variety',
    'Files, APIs, sources that are not databases',
    'Outside AWS, low-latency routing',
  ],
]

const DECISIONS: { need: string; pick: string; pickDetail?: string; runnerUp: string }[] = [
  {
    need: 'Collect MES, LIMS, historian and file-drop data at twenty sites, map it to the common model, survive WAN outages',
    pick: 'NiFi at each site',
    runnerUp:
      'Kafka Connect. It needs a Kafka cluster at each site, or connectors that write across the WAN with no local buffer; files and mixed protocols fit it less well, and it records no per-file lineage.',
  },
  {
    need: 'Central Kafka topics into Iceberg tables in the lakehouse',
    pick: 'The central NiFi cluster with ConsumeKafka and PutIcebergRecord, as in this page’s design',
    runnerUp:
      'Kafka Connect with the Apache Iceberg sink. It commits offsets and Iceberg snapshots together (exactly once) and stays in the Kafka operating model, but NiFi’s provenance then ends at the topic, and the auditor’s trail from file to table needs another source for the last hop. Choose it where that trail is not needed. PutIcebergRecord only appends, so with NiFi the lakehouse removes duplicates with a MERGE.',
  },
  {
    need: 'Nightly cross-site quality trending: wait for all sites, run the models, publish a report, rerun a day',
    pick: 'Airflow',
    runnerUp: 'A CRON-driven NiFi process group. NiFi has no Dag run, task dependencies or backfill.',
  },
  {
    need: 'Replicate each site’s ERP database continuously into the lakehouse',
    pick: 'Debezium on a Kafka Connect cluster beside the central Kafka',
    pickDetail:
      'Debezium’s Kafka Connect source connectors read each site’s ERP transaction log over the WAN, not through the site NiFi, and write one change event per inserted, updated or deleted row to Kafka; each site has its own connector and topic prefix, so every event names its site; while the link is down, changes wait in that log. The Kafka Connect column applies: data passes through, always on, at least once. The key rule: change events are not rows. The central NiFi appends them to a changelog table, and the lakehouse derives the current ERP table: for each site and primary key, the event with the highest log position wins, and a delete removes the row. Arrival order proves nothing, and positions compare only within one site’s log: source.lsn for PostgreSQL; for MySQL the binlog file, then source.pos, then source.row, because rows of one binlog event share source.pos. Compare source.lsn, the binlog file’s number, source.pos and source.row as numbers, not as text: as text, 9 sorts after 10. Size each log for the longest outage: a PostgreSQL replication slot keeps WAL without limit by default, so its disk can fill, and a MySQL binlog purged too early forces a new snapshot, which carries no deletes from the gap, so derive that site’s rows only from the snapshot onward.',
    runnerUp:
      'Flink CDC, if there were no Kafka: it reads the same logs and writes to the lakehouse itself, with its state in Flink checkpoints. AWS Glue with job bookmarks fits only if the lakehouse runs on AWS and hourly batches are enough; this page assumes no particular cloud. NiFi is out: its only change data capture processor is CaptureChangeMySQL.',
  },
  {
    need: 'Deviation records from the SaaS quality-management system into the lakehouse',
    pick: 'Airbyte',
    runnerUp: 'NiFi with InvokeHTTP, paging and state. You would maintain the API client yourself.',
  },
]

export function Choosing() {
  return (
    <Section id="choosing">
      <h3>Lakehouse, common model or data mesh</h3>
      <p>
        These answer different questions. A lakehouse is where data is stored and queried: warehouse features
        (transactions, schemas, fast queries) on open table formats in object storage. Mapping to a common model is a
        modelling step: each site’s fields are mapped to one shared schema as the data enters. A data mesh is an
        ownership model: business domains own their data as products on a self-serve platform, under shared governance.
        For this company the three combine. What follows is this page’s view, reasoned rather than sourced:
      </p>
      <ol>
        <li>One central lakehouse as the shared query target, run by a platform team.</li>
        <li>
          A small common model for the shared core (batch, material, quality result, equipment, sensor tag), keyed by{' '}
          <code>site.id</code> and applied at ingestion, with the raw site data kept unchanged next to it. Keeping the
          raw data supports ALCOA+’s “original or a true copy” and lets a corrected mapping run again. ISA-95, the
          standard for data between manufacturing and enterprise systems, is a starting vocabulary.
        </li>
        <li>
          No data mesh yet. Twenty similar sites are one domain repeated, not twenty domains, and a mesh needs domain
          teams that own data products and a self-serve platform. Borrow its ideas where they pay off: the quality and
          manufacturing domains own the meaning of the common model.
        </li>
      </ol>
      <p>
        NiFi’s place in that: first, collection and mapping close to the source at each site, with a local buffer; this
        is its strongest role here. Second, central ingestion of the raw, common-model and ERP change topics and the
        drop zone into the lakehouse (the reference topic only records that a large file arrived), unless Kafka Connect
        loads the lakehouse from Kafka. Third, if the company later moves to a mesh, per-domain flows on separate NiFi
        instances, because fine-grained component authorization is deprecated for removal since 2.12.
      </p>
      <h3>Three models</h3>
      <p>
        NiFi carries the data: every byte passes through its processors and waits on its disks. Kafka Connect moves data
        between Kafka and other systems; Kafka is the buffer and the state store, and Connect stores nothing itself.
        Airflow orchestrates tasks that move data somewhere else; its docs say XComs (the values tasks pass to each
        other) are “only designed for small amounts of data”. Most rows of the table follow from those three sentences.
      </p>
      <TableFrame label="Comparison of integration tools">
        <table className="ref-table compare">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Aspect</span>
              </th>
              {COLS.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([label, ...cells]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {cells.map((c, i) => (
                  <td key={i}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <h3>Five decisions for this company</h3>
      <dl className="decisions">
        {DECISIONS.map((d) => (
          <div key={d.need}>
            <dt>{d.need}</dt>
            <dd>
              <strong>{d.pick}.</strong> {d.pickDetail && `${d.pickDetail} `}Runner-up: {d.runnerUp}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}
