// Fact sheets for every broker in scope, in one fixed shape, plus the short cells the comparison
// table shows and the traits its requirement filter matches on. Every value traces to the
// sources listed on the sheet.

export type BrokerGroup = 'log' | 'queue' | 'push' | 'store'

export const GROUPS: { id: BrokerGroup; heading: string; intro: string }[] = [
  {
    id: 'log',
    heading: 'Logs',
    intro: 'Reading deletes nothing; every reader keeps its own position, and order holds per partition or shard.',
  },
  {
    id: 'queue',
    heading: 'Queues and routing brokers',
    intro: 'A message is work for one consumer and is gone once acknowledged; per-key order is an option you turn on.',
  },
  {
    id: 'push',
    heading: 'Pub/sub and event routers',
    intro:
      'The broker delivers a copy to every subscription; whether a missed message waits for you depends on the product.',
  },
  {
    id: 'store',
    heading: 'Event store',
    intro: 'Built for event sourcing: one stream per entity, kept forever, appended to only at the version you expect.',
  },
]

export type Trait = 'replay' | 'keyOrder' | 'route' | 'conditional' | 'serverless' | 'fanout'

/**
 * A broker has a trait when any of its modes offers it: SQS and SNS have per-key order through their FIFO
 * variants. What each trait requires:
 * - replay: a reader can go back and read messages it, or another reader, already consumed.
 * - keyOrder: messages with the same key are handled in order while other keys are handled in parallel.
 * - fanout: several readers each get every message. Pub/sub without storage (Redis Pub/Sub, Core NATS) reaches only
 *   readers connected at the time; the fact sheets say so.
 * - route: the broker picks each subscriber's messages by the message's subject, routing key, attributes,
 *   content or event type. Choosing whole topics or channels by name pattern does not count, so Kafka,
 *   Pulsar and Redis Pub/Sub lack it; NATS has it because each message carries its own subject.
 * - conditional: an append succeeds only if the stream or subject is at the version the writer expects.
 * - serverless: no brokers or servers for you to run; capacity may still need choosing (Kinesis shards, Service Bus messaging units).
 */
export const TRAITS: { id: Trait; label: string }[] = [
  { id: 'replay', label: 'Re-read past messages' },
  { id: 'keyOrder', label: 'Per-key order with parallel consumers' },
  { id: 'fanout', label: 'Independent readers of the same messages' },
  { id: 'route', label: 'Filter or route in the broker' },
  { id: 'conditional', label: 'Append only at an expected version' },
  { id: 'serverless', label: 'No servers to run' },
]

/** The dimensions of a fact sheet, in display order. */
export const DIMENSIONS = [
  ['model', 'Model'],
  ['retention', 'Retention'],
  ['ordering', 'Ordering'],
  ['delivery', 'Delivery'],
  ['consumers', 'Consumers'],
  ['replay', 'Replay'],
  ['routing', 'Routing'],
  ['schemas', 'Schemas'],
  ['scaling', 'Scaling unit'],
  ['operations', 'Operations'],
  ['managed', 'Managed'],
  ['fits', 'Fits'],
  ['misfits', 'Misfits'],
  ['parcel', 'Parcel system'],
] as const

export type Dimension = (typeof DIMENSIONS)[number][0]

/** The comparison table's columns: a subset of the dimensions, in short form. */
export const TABLE_DIMENSIONS = [
  'model',
  'retention',
  'ordering',
  'delivery',
  'consumers',
  'replay',
  'routing',
  'schemas',
  'scaling',
  'operations',
] as const satisfies readonly Dimension[]

/** Managed services have no version to pin; their sheets describe them as documented at this date. */
const MANAGED_AS_OF = 'Dec 2026'

export interface Broker {
  id: string
  name: string
  /** The release a self-hosted broker's sheet covers, or the documentation date for a managed service. */
  version: string
  group: BrokerGroup
  sheet: Record<Dimension, string>
  /** Short cells for the comparison table. */
  short: Record<(typeof TABLE_DIMENSIONS)[number], string>
  traits: Trait[]
  recentChanges?: string
  sources: { label: string; url: string }[]
}

export const BROKERS: Broker[] = [
  {
    id: 'kafka',
    name: 'Apache Kafka',
    version: '4.4',
    group: 'log',
    sheet: {
      model: 'Partitioned, replicated log. Share groups (since 4.2) add queue semantics on the same topics.',
      retention:
        'By time or size per topic, regardless of who has read what; or compaction, which keeps at least the latest record per key. Tiered storage moves old segments to object storage.',
      ordering: 'Per partition; the record key picks the partition. A share group gives no ordering guarantee.',
      delivery:
        'At-least-once when consumers commit offsets after processing. The idempotent producer is on by default; transactions make consume, produce and offset commit atomic, which is exactly-once inside Kafka only.',
      consumers:
        'Pull. A consumer group gives each partition to one member, so members beyond the partition count sit idle. A share group hands records of one partition to many consumers, each record accepted, released or rejected on its own, and archives a record after 5 delivery attempts by default.',
      replay:
        'Reset a group’s offsets to the earliest record, a time or an offset. A new group starts at the latest offset unless told otherwise (auto.offset.reset).',
      routing: 'Topic and key only. Filtering happens in consumers, Kafka Streams or Connect.',
      schemas:
        'None in the broker. A registry beside it (Confluent Schema Registry, Apicurio, AWS Glue) checks compatibility; serializers put a schema id in every message, by default in front of the payload.',
      scaling: 'Partition: a consumer group runs at most one member per partition.',
      operations:
        'Brokers plus a KRaft controller quorum (ZooKeeper is gone since 4.0). Partition counts, replicas and disks are your job; heavy for a small team.',
      managed:
        'Amazon MSK (lists Kafka 4.0 to 4.2; share groups not yet on Express brokers), Confluent Cloud, Aiven. Azure Event Hubs speaks the Kafka protocol.',
      fits: 'High-volume streams that many teams read independently, replay, change data capture, compacted state topics.',
      misfits:
        'A per-entity event store: no append conditional on a key’s current version, no fast read of one entity’s events. Task queues with per-message delays. Content routing.',
      parcel:
        'Scan ingestion: yes. Reroute commands: possible with a share group, but retries and dead-lettering are yours. Parcel history: no.',
    },
    short: {
      model: 'Log; queue via share groups',
      retention: 'Time, size or compaction',
      ordering: 'Partition',
      delivery: 'At-least-once; exactly-once inside Kafka',
      consumers: 'Pull; groups, share groups',
      replay: 'Offset or time reset',
      routing: 'Topic and key',
      schemas: 'External registry',
      scaling: 'Partition',
      operations: 'Heavy',
    },
    traits: ['replay', 'keyOrder', 'fanout'],
    recentChanges:
      '4.0 (March 2025) removed ZooKeeper. Share groups (KIP-932, “queues for Kafka”) are production-ready since 4.2. 4.4 was released in October 2026.',
    sources: [
      { label: 'Kafka documentation', url: 'https://kafka.apache.org/documentation/' },
      { label: 'Kafka design: semantics, pull, compaction', url: 'https://kafka.apache.org/42/design/design/' },
      {
        label: 'KIP-932: Queues for Kafka',
        url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka',
      },
      { label: 'Kafka 4.2 upgrade notes', url: 'https://kafka.apache.org/42/getting-started/upgrade/' },
      {
        label: 'Kafka 4.4 release announcement',
        url: 'https://kafka.apache.org/blog/2026/10/22/apache-kafka-4.4.0-release-announcement/',
      },
      {
        label: 'Amazon MSK supported versions',
        url: 'https://docs.aws.amazon.com/msk/latest/developerguide/supported-kafka-versions.html',
      },
    ],
  },
  {
    id: 'kinesis',
    name: 'Amazon Kinesis Data Streams',
    version: MANAGED_AS_OF,
    group: 'log',
    sheet: {
      model: 'Managed sharded log.',
      retention: '24 hours by default, up to 365 days, regardless of consumption.',
      ordering: 'Per shard; the partition key picks the shard.',
      delivery: 'At-least-once: producer retries and consumer restarts both cause duplicates.',
      consumers:
        'Pull with GetRecords, sharing 2 MB/s per shard among all readers, or enhanced fan-out, where each registered consumer gets its own read throughput. The Kinesis Client Library leases shards to workers and checkpoints in DynamoDB.',
      replay: 'From the oldest record, a sequence number or a time.',
      routing: 'None.',
      schemas: 'None in the stream; AWS Glue Schema Registry with its serializers.',
      scaling: 'Shard: 1 MB/s or 1,000 records/s in.',
      operations: 'None for the stream; consumer coordination is yours (or Lambda’s).',
      managed: 'AWS only.',
      fits: 'AWS-native ingestion of clicks, logs and telemetry into Lambda, Firehose or Flink.',
      misfits: 'Retention beyond a year, routing, work queues with per-message retries.',
      parcel: 'Scan ingestion on AWS with no cluster to run: yes, retention set to the replay window.',
    },
    short: {
      model: 'Sharded log',
      retention: '24 h to 365 days',
      ordering: 'Shard',
      delivery: 'At-least-once',
      consumers: 'Pull or enhanced fan-out',
      replay: 'Sequence or time',
      routing: 'None',
      schemas: 'Glue registry',
      scaling: 'Shard',
      operations: 'None',
    },
    traits: ['replay', 'keyOrder', 'fanout', 'serverless'],
    sources: [
      { label: 'Kinesis key concepts', url: 'https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html' },
      {
        label: 'Kinesis quotas and limits',
        url: 'https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html',
      },
      {
        label: 'Handling duplicate records',
        url: 'https://docs.aws.amazon.com/streams/latest/dev/kinesis-record-processor-duplicates.html',
      },
    ],
  },
  {
    id: 'pulsar',
    name: 'Apache Pulsar',
    version: '5.0',
    group: 'log',
    sheet: {
      model:
        'Segmented log stored in Apache BookKeeper; the subscription type decides whether a topic acts as a queue or a stream.',
      retention: 'Retention and backlog quotas per namespace; tiered storage offloads old segments to object storage.',
      ordering:
        'Per partition with Exclusive and Failover subscriptions; per key across consumers with Key_Shared, except after negative acknowledgements or redelivery; none with Shared.',
      delivery:
        'At-least-once; producer deduplication, and transactions for exactly-once produce and acknowledge within Pulsar.',
      consumers:
        'Push with flow permits. Subscription types Exclusive, Failover, Shared and Key_Shared. Dead-letter and retry topics are client features, for Shared and Key_Shared only.',
      replay: 'Reset a subscription’s cursor to a message id or a time; the Reader API reads from any position.',
      routing:
        'Tenants and namespaces, topic patterns, geo-replication built in; Pulsar Functions for light processing.',
      schemas: 'Built-in registry per topic; Avro and JSON schemas default to FULL compatibility.',
      scaling: 'Topic partition; brokers hold no data, so topics move between them without copying.',
      operations: 'The heaviest here: brokers, BookKeeper storage nodes (bookies) and a metadata store.',
      managed: 'StreamNative Cloud.',
      fits: 'Queues and streams on one platform for many tenants, geo-replication, very many topics, long retention.',
      misfits: 'Teams without platform operators; shops built around the Kafka ecosystem.',
      parcel: 'Could carry both the scan stream (Key_Shared by parcel id) and the reroute commands, if you can run it.',
    },
    short: {
      model: 'Log; queue via subscription type',
      retention: 'Retention policy, tiered',
      ordering: 'Partition; key (Key_Shared)',
      delivery: 'At-least-once; dedup, transactions',
      consumers: 'Push; four subscription types',
      replay: 'Cursor reset, Reader',
      routing: 'Namespaces, patterns',
      schemas: 'Built in',
      scaling: 'Partition',
      operations: 'Heavy',
    },
    traits: ['replay', 'keyOrder', 'fanout'],
    recentChanges:
      '5.0 (October 2026, long-term support) adds a client API with three purpose-built consumers (stream, queue, checkpoint) over the same subscription types.',
    sources: [
      { label: 'Pulsar messaging concepts', url: 'https://pulsar.apache.org/docs/next/concepts-messaging/' },
      { label: 'Pulsar schema', url: 'https://pulsar.apache.org/docs/next/schema-understand/' },
      {
        label: 'Announcing Pulsar 5.0',
        url: 'https://pulsar.apache.org/blog/2026/10/05/announcing-apache-pulsar-5-0/',
      },
    ],
  },
  {
    id: 'redis-streams',
    name: 'Redis Streams',
    version: '8.4',
    group: 'log',
    sheet: {
      model: 'Append-only log per key, held in memory, with consumer groups.',
      retention:
        'Trimmed by length (MAXLEN) or id (MINID); bounded by memory, persisted through snapshots (RDB) or an append-only file (AOF).',
      ordering: 'Per stream key; a key lives on one shard.',
      delivery:
        'At-least-once with XREADGROUP and XACK: unacknowledged entries stay in the group’s pending entries list. Replication is asynchronous, so a failover can lose acknowledged writes.',
      consumers:
        'Pull (XREADGROUP with BLOCK). Within a group each entry goes to one consumer, so a group acts as competing consumers, not as Kafka’s partition assignment. XAUTOCLAIM, or since 8.4 the CLAIM option of XREADGROUP, takes over stuck entries.',
      replay: 'XRANGE, or a new group starting at id 0.',
      routing: 'None; spread work across keys yourself.',
      schemas: 'None.',
      scaling: 'Stream key, on one shard.',
      operations: 'Light if Redis already runs.',
      managed: 'Redis Cloud, Amazon ElastiCache and MemoryDB, Azure Managed Redis, Google Memorystore.',
      fits: 'Job queues and short event buffers in applications that already run Redis.',
      misfits: 'System of record, large backlogs, a backbone between teams.',
      parcel: 'None of the three workloads; fine for a depot’s local job queue.',
    },
    short: {
      model: 'Log in memory',
      retention: 'Trim by length or id',
      ordering: 'Stream key',
      delivery: 'At-least-once (XACK)',
      consumers: 'Pull; groups compete per entry',
      replay: 'XRANGE, new group',
      routing: 'None',
      schemas: 'None',
      scaling: 'Stream key',
      operations: 'Light',
    },
    traits: ['replay', 'fanout'],
    sources: [
      { label: 'Redis Streams', url: 'https://redis.io/docs/latest/develop/data-types/streams/' },
      { label: 'XREADGROUP', url: 'https://redis.io/docs/latest/commands/xreadgroup/' },
      { label: 'XTRIM', url: 'https://redis.io/docs/latest/commands/xtrim/' },
      { label: 'Redis replication', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/replication/' },
    ],
  },
  {
    id: 'rabbitmq',
    name: 'RabbitMQ',
    version: '4.4',
    group: 'queue',
    sheet: {
      model: 'Broker whose exchanges route messages to queues (classic, quorum) and to append-only streams.',
      retention:
        'A queue holds a message until it is acknowledged, expires or hits a length limit. A stream keeps messages by size or age, regardless of consumption.',
      ordering:
        'Per queue: the broker dequeues in FIFO order, but a redelivery can change the order when several consumers share a queue. Per stream; a super stream is partitioned, with single active consumer keeping order per partition.',
      delivery:
        'At-least-once with publisher confirms and manual acknowledgements; at-most-once with automatic acknowledgement. A quorum queue drops or dead-letters a message after 20 deliveries by default.',
      consumers:
        'Push with a prefetch limit; competing consumers per queue; optional single active consumer. Streams are read from an offset: first, last, next, a number or a time.',
      replay: 'Streams only. An acknowledged queue message is gone.',
      routing:
        'The richest here: direct, topic (wildcards), fanout and headers exchanges, exchange-to-exchange bindings.',
      schemas: 'None.',
      scaling: 'Queue: each queue has one leader node, so spread load across queues or a super stream.',
      operations:
        'Erlang cluster, usually three nodes; quorum queues and metadata replicate with Raft. Memory and disk alarms block publishing connections. Moderate.',
      managed: 'Amazon MQ for RabbitMQ, CloudAMQP, Tanzu RabbitMQ.',
      fits: 'Work queues, request-reply, routing between services, per-message retries and dead-lettering, delayed messages.',
      misfits: 'Many teams re-reading long history at high volume; an event store.',
      parcel:
        'Reroute commands when self-hosted: yes, a quorum queue with a single active consumer and a dead-letter exchange (order holds per queue, not per parcel).',
    },
    short: {
      model: 'Queues and streams',
      retention: 'Until ack; streams by size or age',
      ordering: 'Queue; stream',
      delivery: 'At-least-once (confirms, acks)',
      consumers: 'Push with prefetch',
      replay: 'Streams only',
      routing: 'Exchanges: topic, headers, fanout',
      schemas: 'None',
      scaling: 'Queue',
      operations: 'Moderate',
    },
    traits: ['replay', 'keyOrder', 'fanout', 'route'],
    recentChanges:
      '4.0 removed classic queue mirroring and set the quorum queue delivery limit to 20. 4.3 runs on the Khepri metadata store only. 4.4 (October 2026) adds delayed messages on quorum queues.',
    sources: [
      { label: 'Quorum queues', url: 'https://www.rabbitmq.com/docs/quorum-queues' },
      { label: 'Streams', url: 'https://www.rabbitmq.com/docs/streams' },
      { label: 'Queues: message ordering', url: 'https://www.rabbitmq.com/docs/queues' },
      { label: 'Memory and disk alarms', url: 'https://www.rabbitmq.com/docs/alarms' },
      { label: 'Confirms and acknowledgements', url: 'https://www.rabbitmq.com/docs/confirms' },
      { label: 'RabbitMQ 4.4 release', url: 'https://www.rabbitmq.com/blog/2026/10/20/rabbitmq-4.4-release' },
    ],
  },
  {
    id: 'sqs',
    name: 'Amazon SQS',
    version: MANAGED_AS_OF,
    group: 'queue',
    sheet: {
      model: 'Managed queue, standard or FIFO.',
      retention: 'Until deleted: 1 minute to 14 days, 4 days by default. Messages up to 1 MiB.',
      ordering: 'Standard: not guaranteed. FIFO: per message group id.',
      delivery:
        'Standard: at-least-once, a copy can arrive again. FIFO: sends with the same deduplication id within 5 minutes are stored once, which AWS calls exactly-once processing. A message not deleted before its visibility timeout is received again on either type.',
      consumers:
        'Pull with long polling; a received message is hidden for the visibility timeout; competing consumers. FIFO keeps a group’s next message back while one of the group is in flight.',
      replay: 'None. Dead-letter redrive moves messages back.',
      routing: 'None; SNS or EventBridge in front gives fan-out.',
      schemas: 'None.',
      scaling:
        'Standard: nothing to manage. FIFO: 300 transactions per second per API action and partition without high-throughput mode; parallelism equals the number of active message groups.',
      operations: 'None.',
      managed: 'AWS only.',
      fits: 'Work queues in front of Lambda or containers, burst buffering, fair sharing between tenants (fair queues).',
      misfits: 'Several independent readers, replay, high-volume ordered streams.',
      parcel:
        'Reroute commands on AWS: FIFO, MessageGroupId set to the parcel id. A dead-letter queue gives up order for the parcel whose command it takes.',
    },
    short: {
      model: 'Queue',
      retention: '≤ 14 days, until deleted',
      ordering: 'None; FIFO: message group',
      delivery: 'At-least-once; FIFO send dedup 5 min',
      consumers: 'Pull, visibility timeout',
      replay: 'None',
      routing: 'None',
      schemas: 'None',
      scaling: 'Managed; FIFO groups',
      operations: 'None',
    },
    traits: ['keyOrder', 'serverless'],
    recentChanges:
      '2025: messages up to 1 MiB; fair queues on standard queues use MessageGroupId as a tenant id, without ordering. AWS warns that a dead-letter queue on a FIFO queue breaks the exact order.',
    sources: [
      {
        label: 'SQS message quotas',
        url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html',
      },
      {
        label: 'FIFO exactly-once processing',
        url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html',
      },
      {
        label: 'Visibility timeout',
        url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html',
      },
      {
        label: 'Dead-letter queues',
        url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html',
      },
      {
        label: 'Fair queues',
        url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-fair-queues.html',
      },
    ],
  },
  {
    id: 'service-bus',
    name: 'Azure Service Bus',
    version: MANAGED_AS_OF,
    group: 'queue',
    sheet: {
      model:
        'Managed broker: queues, and topics whose subscriptions are durable queues. Basic, Standard and Premium tiers.',
      retention:
        'Until settled or its time to live expires. 256 KB per message on Standard; Premium 1 MB by default, up to 100 MB over AMQP.',
      ordering:
        'None by default. Per session (SessionId): a receiver holds an exclusive lock on one session’s messages.',
      delivery:
        'At-least-once with peek-lock, at-most-once with receive-and-delete. Duplicate detection drops a repeated MessageId within a window (10 minutes by default, up to 7 days; not on Basic). After MaxDeliveryCount (10 by default) a message moves to the dead-letter subqueue.',
      consumers:
        'Pull over AMQP (SDK processors look like push); competing consumers; sessions give one receiver per session.',
      replay: 'None.',
      routing:
        'Subscription rules with SQL, boolean and correlation filters; SQL actions edit properties; auto-forwarding.',
      schemas: 'None in Service Bus.',
      scaling: 'Namespace; messaging units on Premium.',
      operations: 'None.',
      managed: 'Azure only.',
      fits: 'Per-entity ordered workflows (sessions), deduplication, scheduled messages, transactions.',
      misfits: 'Replay and long retention (Event Hubs is Azure’s log); high-volume analytics.',
      parcel: 'Reroute commands on Azure: a queue with sessions keyed by parcel id.',
    },
    short: {
      model: 'Queues and topic subscriptions',
      retention: 'Until settled or expired',
      ordering: 'Session',
      delivery: 'At-least-once; dup detection',
      consumers: 'Pull; sessions',
      replay: 'None',
      routing: 'SQL and correlation filters',
      schemas: 'None',
      scaling: 'Namespace',
      operations: 'None',
    },
    traits: ['keyOrder', 'fanout', 'route', 'serverless'],
    sources: [
      { label: 'Message sessions', url: 'https://learn.microsoft.com/azure/service-bus-messaging/message-sessions' },
      {
        label: 'Duplicate detection',
        url: 'https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection',
      },
      {
        label: 'Dead-letter queues',
        url: 'https://learn.microsoft.com/azure/service-bus-messaging/service-bus-dead-letter-queues',
      },
      { label: 'Quotas', url: 'https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas' },
      { label: 'Topic filters', url: 'https://learn.microsoft.com/azure/service-bus-messaging/topic-filters' },
    ],
  },
  {
    id: 'sns',
    name: 'Amazon SNS',
    version: MANAGED_AS_OF,
    group: 'push',
    sheet: {
      model: 'Managed pub/sub that pushes to SQS, Lambda, HTTP(S), email, SMS and mobile push.',
      retention: 'Standard topics: none beyond delivery retries. FIFO topics: an archive of up to 365 days.',
      ordering: 'Standard: none. FIFO: per message group.',
      delivery: 'At-least-once with retries per protocol; a dead-letter queue (SQS) per subscription.',
      consumers: 'Push.',
      replay: 'FIFO topics only, from the archive.',
      routing: 'Subscription filter policies on message attributes or body.',
      schemas: 'None.',
      scaling: 'Managed.',
      operations: 'None.',
      managed: 'AWS only.',
      fits: 'Fan-out to several SQS queues (the AWS durable pub/sub idiom); notifications to people and devices.',
      misfits: 'Readers that set their own pace without a queue in between; replay on standard topics.',
      parcel: 'ParcelDelivered to the SQS queues of Notifications and Billing.',
    },
    short: {
      model: 'Push pub/sub',
      retention: 'None; FIFO archive',
      ordering: 'None; FIFO: group',
      delivery: 'At-least-once, retries',
      consumers: 'Push',
      replay: 'FIFO archive only',
      routing: 'Filter policies',
      schemas: 'None',
      scaling: 'Managed',
      operations: 'None',
    },
    traits: ['keyOrder', 'fanout', 'route', 'serverless', 'replay'],
    sources: [
      {
        label: 'FIFO archiving and replay',
        url: 'https://docs.aws.amazon.com/sns/latest/dg/fifo-message-archiving-replay.html',
      },
      { label: 'Message filtering', url: 'https://docs.aws.amazon.com/sns/latest/dg/sns-message-filtering.html' },
      { label: 'Dead-letter queues', url: 'https://docs.aws.amazon.com/sns/latest/dg/sns-dead-letter-queues.html' },
    ],
  },
  {
    id: 'eventbridge',
    name: 'Amazon EventBridge',
    version: MANAGED_AS_OF,
    group: 'push',
    sheet: {
      model: 'Managed event bus with content-based rules; Pipes and Scheduler beside it.',
      retention: 'None on the bus; an optional archive.',
      ordering:
        'No ordering guarantee is documented for event buses; archive replay is documented as not necessarily in order.',
      delivery:
        'At-least-once to targets: retries for 24 hours and up to 185 times by default, then a dead-letter queue if one is set, otherwise the event is dropped.',
      consumers: 'Push to targets: Lambda, SQS, Step Functions, HTTP endpoints, other buses.',
      replay: 'From an archive back to the same bus, not in order; replayed events carry a replay-name field.',
      routing:
        'Event patterns on any JSON field (prefix, numeric, exists, anything-but); input transformation; cross-account buses.',
      schemas:
        'Schema registry with discovery from bus traffic and code bindings; it documents events rather than rejecting them.',
      scaling: 'Managed, with account quotas.',
      operations: 'None.',
      managed: 'AWS only.',
      fits: 'Integration between services, accounts and SaaS sources where routing by content matters more than order.',
      misfits: 'Ordered streams, high volume, consumers that pull or replay at their own pace.',
      parcel: 'Routing DeliveryAttemptFailed and ParcelDelivered to other teams’ accounts.',
    },
    short: {
      model: 'Event router',
      retention: 'None; optional archive',
      ordering: 'Not documented',
      delivery: 'At-least-once; 24 h retries',
      consumers: 'Push to targets',
      replay: 'Archive, unordered',
      routing: 'Content patterns',
      schemas: 'Registry, discovery',
      scaling: 'Managed',
      operations: 'None',
    },
    traits: ['fanout', 'route', 'serverless', 'replay'],
    sources: [
      {
        label: 'Retry policy',
        url: 'https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-rule-retry-policy.html',
      },
      { label: 'Archive and replay', url: 'https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-archive.html' },
      {
        label: 'Event patterns',
        url: 'https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-event-patterns.html',
      },
      { label: 'Schema registry', url: 'https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-schema.html' },
    ],
  },
  {
    id: 'pubsub',
    name: 'Google Pub/Sub',
    version: MANAGED_AS_OF,
    group: 'push',
    sheet: {
      model:
        'Managed global pub/sub; each subscription is its own durable backlog. Pull, push and export (BigQuery, Cloud Storage) subscriptions.',
      retention:
        'Unacknowledged messages 10 minutes to 31 days, 7 days by default; acknowledged ones optionally; topics up to 31 days.',
      ordering:
        'None by default. Per ordering key when the subscription enables it, for messages published in the same region.',
      delivery:
        'At-least-once. Exactly-once delivery is an option on pull subscriptions (StreamingPull included), within one region.',
      consumers:
        'StreamingPull, pull or push; competing consumers within a subscription; dead-letter topic after 5 to 100 attempts, best effort.',
      replay: 'Seek a subscription to a time or a snapshot.',
      routing: 'Subscription filters on attributes.',
      schemas:
        'Topic schemas in Avro or Protocol Buffers, with revisions; a message that does not conform is not published.',
      scaling: 'Managed, with quotas per project and region.',
      operations: 'None.',
      managed: 'Google Cloud only.',
      fits: 'Ingestion and fan-out on Google Cloud, feeding Dataflow and BigQuery.',
      misfits: 'Partition-level offset control; an event store.',
      parcel: 'Scan ingestion on Google Cloud, ordering key set to the parcel id.',
    },
    short: {
      model: 'Pub/sub, durable subscriptions',
      retention: '≤ 31 days',
      ordering: 'Ordering key, one region',
      delivery: 'At-least-once; exactly-once option',
      consumers: 'StreamingPull, pull, push',
      replay: 'Seek to time or snapshot',
      routing: 'Attribute filters',
      schemas: 'Built in, enforced',
      scaling: 'Managed',
      operations: 'None',
    },
    traits: ['replay', 'keyOrder', 'fanout', 'route', 'serverless'],
    sources: [
      { label: 'Message retention', url: 'https://docs.cloud.google.com/pubsub/docs/subscription-message-retention' },
      { label: 'Ordering', url: 'https://docs.cloud.google.com/pubsub/docs/ordering' },
      { label: 'Exactly-once delivery', url: 'https://docs.cloud.google.com/pubsub/docs/exactly-once-delivery' },
      { label: 'Handling failures', url: 'https://docs.cloud.google.com/pubsub/docs/handling-failures' },
      { label: 'Replay with seek', url: 'https://docs.cloud.google.com/pubsub/docs/replay-overview' },
      { label: 'Schemas', url: 'https://docs.cloud.google.com/pubsub/docs/schemas' },
    ],
  },
  {
    id: 'nats',
    name: 'NATS and JetStream',
    version: '2.15',
    group: 'push',
    sheet: {
      model:
        'Core NATS: subject-based pub/sub and request-reply, in memory. JetStream, in the same server: streams that capture subjects, read through server-side consumers.',
      retention:
        'Core: none. JetStream: Limits (age, size, count, per subject), Interest (kept until every consumer has acknowledged) or WorkQueue (removed on first acknowledgement).',
      ordering:
        'Core: in publish order per publisher, with nothing kept to re-read. JetStream: one sequence per stream; redeliveries and several pullers break processing order.',
      delivery:
        'Core: at-most-once, only to subscribers connected at publish time. JetStream: at-least-once with acknowledgements; a repeated Nats-Msg-Id inside the duplicate window (2 minutes by default) is stored once. A publish can require the subject to be at an expected sequence (Nats-Expected-Last-Subject-Sequence), which gives optimistic concurrency per subject.',
      consumers:
        'Core: push to subscriptions; queue groups give competing consumers. JetStream: pull or push consumers with AckWait and MaxDeliver; no built-in dead-letter queue, only an advisory when MaxDeliver is reached.',
      replay: 'JetStream: deliver all, the last, new only, from a sequence or from a time.',
      routing:
        'Hierarchical subjects with * and > wildcards; consumer subject filters; sources and mirrors between streams.',
      schemas: 'None.',
      scaling: 'Core: the cluster; subjects cost nothing. JetStream: the stream, one Raft group.',
      operations:
        'One small Go binary; light. A client that cannot keep up loses messages and, past a limit, its connection.',
      managed: 'Synadia Cloud.',
      fits: 'Request-reply and pub/sub between services, edge sites joined by leaf nodes, durable work queues, a key-value store.',
      misfits: 'Core: anything that must survive a consumer outage. JetStream: analytics ecosystems at Kafka’s scale.',
      parcel:
        'Depot scanners publishing through a local server that forwards to the central stream when the link is back.',
    },
    short: {
      model: 'Pub/sub; JetStream log',
      retention: 'None; JetStream policies',
      ordering: 'JetStream: stream',
      delivery: 'At-most-once; JetStream at-least-once',
      consumers: 'Push; JetStream pull or push',
      replay: 'JetStream: sequence or time',
      routing: 'Subjects, wildcards',
      schemas: 'None',
      scaling: 'Stream',
      operations: 'Light',
    },
    traits: ['replay', 'fanout', 'route', 'conditional'],
    recentChanges:
      '2.12 (2025) added atomic batch publish and delayed message scheduling. 2.15 was released in September 2026.',
    sources: [
      { label: 'Core NATS', url: 'https://docs.nats.io/nats-concepts/core-nats' },
      { label: 'JetStream streams', url: 'https://docs.nats.io/nats-concepts/jetstream/streams' },
      { label: 'JetStream consumers', url: 'https://docs.nats.io/nats-concepts/jetstream/consumers' },
      { label: 'JetStream headers', url: 'https://docs.nats.io/reference/jetstream/api/headers' },
      { label: 'Slow consumers', url: 'https://docs.nats.io/running-a-nats-service/nats_admin/slow_consumers' },
      { label: 'Release notes', url: 'https://docs.nats.io/release-notes/whats_new' },
    ],
  },
  {
    id: 'redis-pubsub',
    name: 'Redis Pub/Sub',
    version: '8.4',
    group: 'push',
    sheet: {
      model: 'Fire-and-forget pub/sub to the subscribers connected right now. Unrelated to Redis Streams.',
      retention: 'None.',
      ordering: 'None guaranteed.',
      delivery: 'At-most-once: a subscriber that is disconnected loses the message for good.',
      consumers: 'Push to subscribed connections.',
      replay: 'None.',
      routing: 'Channels and glob patterns.',
      schemas: 'None.',
      scaling: 'The Redis node or shard.',
      operations: 'Light if Redis already runs.',
      managed: 'Same as Redis Streams.',
      fits: 'Cache invalidation, live screen updates, anything where a missed message does no harm.',
      misfits: 'Anything that must survive a restart or a slow subscriber.',
      parcel: 'Live map updates in the depot dashboard.',
    },
    short: {
      model: 'Pub/sub, no storage',
      retention: 'None',
      ordering: 'None',
      delivery: 'At-most-once',
      consumers: 'Push',
      replay: 'None',
      routing: 'Channels, patterns',
      schemas: 'None',
      scaling: 'Node or shard',
      operations: 'Light',
    },
    traits: ['fanout'],
    sources: [{ label: 'Redis Pub/Sub', url: 'https://redis.io/docs/latest/develop/pubsub/' }],
  },
  {
    id: 'kurrentdb',
    name: 'KurrentDB',
    version: '26.1',
    group: 'store',
    sheet: {
      model: 'Event store database: many small streams, one per entity, plus $all, one global log of everything.',
      retention: 'Forever by default; per-stream limits by age or count, then scavenging reclaims space.',
      ordering: 'Per stream by revision; $all in one global order per cluster.',
      delivery:
        'An append is atomic and states the revision it expects (any, no stream, stream exists, or a number); if the stream moved on, the append fails. Subscriptions are at-least-once.',
      consumers:
        'Catch-up subscriptions: the client keeps its checkpoint and gets events in order. Persistent subscriptions: server-side groups with competing consumers, retries and parking; ordering not guaranteed.',
      replay: 'Read any stream from revision 0, or $all from any position: the core use.',
      routing: 'Stream naming conventions, indexes by category and event type, filtered subscriptions to $all.',
      schemas:
        'No schema registry or compatibility check documented; old event versions are handled in code, usually with upcasters.',
      scaling: 'The cluster: one leader takes all writes.',
      operations:
        'Three-node cluster for high availability. Kurrent License v1 is source-available. From 26.2 (announced), more than one node needs an Enterprise licence; 26.1 and earlier keep their terms.',
      managed: 'Kurrent Cloud.',
      fits: 'Event sourcing of business entities: a stream per entity, concurrency checks, projections into read models.',
      misfits: 'High-volume integration backbone, fan-out at Kafka’s scale, work queues.',
      parcel: 'Parcel history as the system of record: yes, a stream per parcel.',
    },
    short: {
      model: 'Event store',
      retention: 'Forever by default',
      ordering: 'Stream; $all',
      delivery: 'Expected-revision appends',
      consumers: 'Catch-up, persistent',
      replay: 'Any stream from 0',
      routing: 'Streams, indexes',
      schemas: 'In code (upcasters)',
      scaling: 'Cluster, one leader',
      operations: 'Moderate',
    },
    traits: ['replay', 'fanout', 'route', 'conditional'],
    recentChanges:
      'EventStoreDB was renamed KurrentDB in 25.0, which also changed the licence. 26.2 is announced with Free and Enterprise editions but has not shipped.',
    sources: [
      { label: 'KurrentDB 26.1 what’s new', url: 'https://docs.kurrent.io/server/v26.1/quick-start/whatsnew' },
      { label: 'Appending events', url: 'https://docs.kurrent.io/clients/node/v1.3/appending-events' },
      {
        label: 'Persistent subscriptions',
        url: 'https://docs.kurrent.io/server/v26.1/features/persistent-subscriptions',
      },
      {
        label: 'Subscriptions and server-side filtering',
        url: 'https://docs.kurrent.io/clients/node/v1.3/subscriptions',
      },
      {
        label: 'Licensing in 26.2',
        url: 'https://kurrentdb.kurrent.io/blog/licensing-in-kurrentdb-v26-2-and-beyond-what-s-free-and-what-s-licensed',
      },
    ],
  },
]

/** Kafka-compatible and cloud cousins that get a line, not a sheet. */
export const SHORT_NOTES: { name: string; text: string; url: string }[] = [
  {
    name: 'Redpanda',
    text: 'A Kafka-API-compatible broker written in C++, without JVM or ZooKeeper. Clients see Kafka’s semantics; operations differ. Business Source License.',
    url: 'https://docs.redpanda.com/current/get-started/intro-to-events/',
  },
  {
    name: 'Azure Event Hubs',
    text: 'Azure’s partitioned append-only log, with a Kafka protocol endpoint: the Kinesis of Azure.',
    url: 'https://learn.microsoft.com/azure/event-hubs/event-hubs-about',
  },
  {
    name: 'Azure Event Grid',
    text: 'Azure’s event router over HTTP, with push and pull delivery: the EventBridge of Azure.',
    url: 'https://learn.microsoft.com/azure/event-grid/overview',
  },
]

/** Brokers that have every one of the required traits. */
export function brokersWithAllTraits(required: Trait[], brokers: readonly Broker[] = BROKERS): Broker[] {
  return brokers.filter((b) => required.every((t) => b.traits.includes(t)))
}

/** What the comparison filter announces for `matching` matches out of `total` brokers, with `ticked` traits required. */
export function filterSummary({
  ticked,
  matching,
  total,
}: {
  ticked: number
  matching: number
  total: number
}): string {
  if (ticked === 0) return `All ${total} brokers shown.`
  const what = ticked === 1 ? 'this' : 'all of these'
  if (matching === 0) return `No broker has ${what}; all ${total} are dimmed.`
  if (matching === total) return `All ${total} brokers have ${what}.`
  if (matching === 1) return `1 of ${total} brokers has ${what}; the rest are dimmed.`
  return `${matching} of ${total} brokers have ${what}; the rest are dimmed.`
}
