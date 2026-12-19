import { BROKERS } from '../brokers'
import { SIMPLIFIES as CHANNEL_SIMPLIFIES } from '../sim/channel'
import { SIMPLIFIES as CRASH_SIMPLIFIES } from '../sim/crash'
import { SIMPLIFIES as SAGA_SIMPLIFIES } from '../sim/saga'
import { VERSIONS } from '../meta'
import { Ext, Link } from './Link'

const CONCEPTS: { heading: string; to: string; sources: [string, string][] }[] = [
  {
    heading: 'Events, commands and documents',
    to: 'meaning',
    sources: [
      [
        'Hohpe and Woolf, Enterprise Integration Patterns: messaging',
        'https://www.enterpriseintegrationpatterns.com/patterns/messaging/',
      ],
      ['CloudEvents specification', 'https://github.com/cloudevents/spec/blob/main/cloudevents/spec.md'],
    ],
  },
  {
    heading: 'Four things called event-driven',
    to: 'four-patterns',
    sources: [
      ['Fowler, What do you mean by “Event-Driven”?', 'https://martinfowler.com/articles/201701-event-driven.html'],
      ['Fowler, Event Sourcing', 'https://martinfowler.com/eaaDev/EventSourcing.html'],
      ['Fowler, CQRS', 'https://martinfowler.com/bliki/CQRS.html'],
    ],
  },
  {
    heading: 'Queues, logs and pub/sub',
    to: 'channels',
    sources: [
      [
        'EIP: Competing Consumers',
        'https://www.enterpriseintegrationpatterns.com/patterns/messaging/CompetingConsumers.html',
      ],
      ['KIP-932: Queues for Kafka', 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka'],
      ['Kafka design: push vs pull', 'https://kafka.apache.org/42/design/design/'],
    ],
  },
  {
    heading: 'Changing an event’s shape',
    to: 'schemas',
    sources: [
      [
        'Confluent: schema evolution and compatibility',
        'https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html',
      ],
      ['Avro specification', 'https://avro.apache.org/docs/1.12.0/specification/'],
      ['AWS Glue Schema Registry', 'https://docs.aws.amazon.com/glue/latest/dg/schema-registry.html'],
      ['Greg Young, Versioning in an Event Sourced System', 'https://leanpub.com/esversioning/read'],
    ],
  },
  {
    heading: 'Lost and duplicate messages',
    to: 'delivery',
    sources: [
      ['microservices.io: Transactional outbox', 'https://microservices.io/patterns/data/transactional-outbox.html'],
      [
        'microservices.io: Idempotent consumer',
        'https://microservices.io/patterns/communication-style/idempotent-consumer.html',
      ],
      [
        'KIP-98: Exactly Once Delivery and Transactional Messaging',
        'https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging',
      ],
    ],
  },
  {
    heading: 'Reroute as a saga',
    to: 'saga',
    sources: [
      ['microservices.io: Saga', 'https://microservices.io/patterns/data/saga.html'],
      ['Garcia-Molina and Salem, Sagas (1987)', 'https://www.cs.cornell.edu/andru/cs711/2002fa/reading/sagas.pdf'],
      ['EIP: Process Manager', 'https://www.enterpriseintegrationpatterns.com/patterns/messaging/ProcessManager.html'],
    ],
  },
  {
    heading: 'Streaming data out of a database',
    to: 'cdc',
    sources: [
      ['Debezium 3.8 architecture', 'https://debezium.io/documentation/reference/3.8/architecture.html'],
      ['Debezium PostgreSQL connector', 'https://debezium.io/documentation/reference/3.8/connectors/postgresql.html'],
      ['Debezium MySQL connector', 'https://debezium.io/documentation/reference/3.8/connectors/mysql.html'],
      [
        'Debezium outbox event router',
        'https://debezium.io/documentation/reference/3.8/transformations/outbox-event-router.html',
      ],
      ['Kafka Connect overview', 'https://kafka.apache.org/44/kafka-connect/overview/'],
      ['AWS DMS: ongoing replication (CDC)', 'https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html'],
      [
        'AWS DMS: Kinesis Data Streams as a target',
        'https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Target.Kinesis.html',
      ],
      ['AWS DMS: targets', 'https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Target.html'],
      ['Amazon Data Firehose', 'https://docs.aws.amazon.com/firehose/latest/dev/what-is-this-service.html'],
      ['Amazon Data Firehose: data delivery', 'https://docs.aws.amazon.com/firehose/latest/dev/basic-deliver.html'],
      [
        'Amazon Data Firehose: Snowflake destination end of support',
        'https://docs.aws.amazon.com/firehose/latest/dev/firehose-snowflake-end-of-support.html',
      ],
      [
        'Confluent Amazon S3 sink connector',
        'https://docs.confluent.io/kafka-connectors/s3-sink/current/overview.html',
      ],
      ['Snowflake: Snowpipe', 'https://docs.snowflake.com/en/user-guide/data-load-snowpipe-intro'],
      [
        'Snowflake: Snowpipe auto-ingest for Amazon S3',
        'https://docs.snowflake.com/en/user-guide/data-load-snowpipe-auto-s3',
      ],
      [
        'Snowflake: Snowpipe Streaming',
        'https://docs.snowflake.com/en/user-guide/snowpipe-streaming/data-load-snowpipe-streaming-overview',
      ],
      [
        'Snowflake Connector for Kafka (v4): how it works',
        'https://docs.snowflake.com/en/user-guide/kafka-connector/how-the-connector-works',
      ],
      ['Snowflake: MERGE', 'https://docs.snowflake.com/en/sql-reference/sql/merge'],
      ['Snowflake: streams', 'https://docs.snowflake.com/en/user-guide/streams-intro'],
      ['Snowflake: tasks', 'https://docs.snowflake.com/en/user-guide/tasks-intro'],
      ['Snowflake: dynamic tables', 'https://docs.snowflake.com/en/user-guide/dynamic-tables-about'],
    ],
  },
]

export function Sources() {
  return (
    <>
      <p>
        {VERSIONS} Version facts come from vendor release pages, announcements and blog posts as found in December 2026.
        Each fact sheet links the vendor pages its other values come from.
      </p>
      <h3 id="simplified">Where the page simplifies</h3>
      <ul>
        <li>Scan channel: {CHANNEL_SIMPLIFIES}</li>
        <li>Crash point: {CRASH_SIMPLIFIES}</li>
        <li>Reroute saga: {SAGA_SIMPLIFIES}</li>
        <li>The comparison table shortens the fact sheets; the sheet is the reference when they seem to differ.</li>
      </ul>
      <h3 id="concepts">Concepts</h3>
      <dl className="terms">
        {CONCEPTS.map((c) => (
          <div key={c.to}>
            <dt>
              <Link to={c.to}>{c.heading}</Link>
            </dt>
            <dd>
              {c.sources.map(([label, url], i) => (
                <span key={url}>
                  {i > 0 && '; '}
                  <Ext href={url}>{label}</Ext>
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <h3 id="broker-docs">Brokers</h3>
      <dl className="terms">
        {BROKERS.map((b) => (
          <div key={b.id}>
            <dt>
              <Link to={`brokers/${b.id}`}>
                {b.name} {b.version}
              </Link>
            </dt>
            <dd>
              {b.sources.map((s, i) => (
                <span key={s.url}>
                  {i > 0 && '; '}
                  <Ext href={s.url}>{s.label}</Ext>
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <h3 id="left-out">Left out, and where to read instead</h3>
      <ul>
        <li>Installing and operating clusters: each product’s own documentation, linked above.</li>
        <li>Client code beyond short snippets that show the semantics: the client libraries’ documentation.</li>
        <li>Pricing: the vendors’ pricing pages.</li>
        <li>Stream processing frameworks (Flink, Kafka Streams, Spark): their own documentation.</li>
        <li>
          Throughput benchmarks across brokers: they are vendor-written and version-bound; use the scaling unit and
          quota pages instead.
        </li>
      </ul>
    </>
  )
}
