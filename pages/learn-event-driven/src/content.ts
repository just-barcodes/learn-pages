import type { PresetId } from './channel'
// Shared mockup copy. Every direction shows the same opening, sections and scan channel;
// only the look and the page flow differ. Section text is draft, not final.

export const TITLE = 'Event-driven systems and their brokers'

export const AUDIENCE =
  'Developers who have published and consumed messages on several brokers and want one model that explains all of them.'

export const SCOPE =
  'Covers events and commands, the patterns built on them, queues, logs and pub/sub, ordering, delivery guarantees, failures, schema evolution and sagas, then Kafka, RabbitMQ, NATS, KurrentDB, the AWS services, Azure Service Bus, Google Pub/Sub, Redis and Pulsar. Leaves out installation and operations, client code beyond short snippets, pricing beyond one-line notes, stream processing frameworks and throughput benchmarks.'

export const VERSION =
  'Versions covered: Kafka 4.4, RabbitMQ 4.4, NATS 2.15, KurrentDB 26.1, Pulsar 5.0 (release date to verify); AWS, Azure and Google services as of December 2026.'

export const GOALS = [
  'Classify a message as event, command or document, and a design as event notification, event-carried state transfer, event sourcing or CQRS, and say what each couples.',
  'Predict which consumer receives which messages on a queue, a log and pub/sub, with competing consumers, consumer groups, share groups and fan-out, including a consumer that joins late.',
  'Trace one message through publish, process and acknowledge, name where loss and duplicates arise, and pick the fix; state what each product’s “exactly-once” covers.',
  'Choose a partition key and predict ordering, parallelism, hot partitions, poison-message blocking, dead-letter behaviour and backpressure.',
  'Design a multi-step process as a saga, choreographed or orchestrated, with compensations.',
  'Shortlist brokers for a use case from its requirements and justify the pick.',
  'Evolve an event’s schema without breaking consumers or replay.',
]

export type InteractionId = 'A' | 'B' | 'C'

export interface Section {
  id: string
  heading: string
  /** Indexes into GOALS (0-based). */
  goals: number[]
  draft: string
  interaction?: InteractionId
  /**
   * Interaction A sections: the preset the scan channel starts from and the prediction the reader makes first.
   * The first such section hosts the channel in scrolling layouts.
   */
  channel?: { preset: PresetId; predict: string }
  /** Sample reference material shown under the section. */
  extra?: 'sheet' | 'table'
  /** Reference part of the page (fact sheets, table, sources). */
  reference?: boolean
}

export const SECTIONS: Section[] = [
  {
    id: 'three-questions',
    heading: 'One parcel, three questions',
    goals: [0, 1, 2, 3, 4, 5, 6],
    draft:
      'A scan leaves a depot scanner and reaches notifications, ETA, billing and the data team; a reroute request starts a process across four services. Every message system answers three questions about them: what the message means, how services use it, and what the broker does with it once it is read.',
  },
  {
    id: 'meaning',
    heading: 'Events, commands and documents',
    goals: [0],
    draft:
      'ParcelDelivered is a fact the parcel service owns. SendDeliveryNotification is a request one handler may refuse. A full Parcel record is a document to copy. Put the command on a topic with three subscribers and the customer gets three SMS.',
  },
  {
    id: 'four-patterns',
    heading: 'Four things called event-driven',
    goals: [0],
    draft:
      'The same delivery as event notification (billing calls back for the weight), event-carried state transfer (the weight is in the event), event sourcing (the parcel’s history is its state) and a CQRS read model (parcels per depot). What each couples, and what breaks when the parcel service is down.',
  },
  {
    id: 'channels',
    heading: 'Queues, logs and pub/sub',
    goals: [1],
    draft:
      'Three questions sort every channel: does reading delete the message, does every subscriber get a copy, can it be read again? Competing consumers, consumer groups, share groups and fan-out; push and pull; retention and replay for a data team that joins a day late.',
    interaction: 'A',
    channel: {
      preset: 'late',
      predict: 'The data team joins a day late. What can it still read on a log, and on a queue?',
    },
  },
  {
    id: 'schemas',
    heading: 'Changing an event’s shape',
    goals: [6],
    draft:
      'Replay is what makes schema change hard: a log or an event store hands out events written years ago. ParcelScanned v1 to v2 adds scannerFirmware and renames depot. Compatibility modes by upgrade order, what a registry rejects, upcasting for the event-sourced parcel history.',
  },
  {
    id: 'ordering',
    heading: 'Ordering and partitions',
    goals: [3],
    draft:
      'Delivery order holds within one partition, queue or message group, and processing order only if one consumer handles it at a time; a key is how related messages land in the same one. Keying scans by parcel, by depot or not at all; the hot partition at the hub; idle consumers beyond the partition count; what adding partitions does to existing keys; how retries reorder.',
    interaction: 'A',
    channel: {
      preset: 'depot',
      predict: 'Keyed by depot: which partition runs hot, and what happens to the order of one parcel’s scans?',
    },
  },
  {
    id: 'delivery',
    heading: 'Lost and duplicate messages',
    goals: [2],
    draft:
      'One ParcelDelivered through receive, database write, SMS and acknowledge. Where loss and duplicates come from; outbox, inbox and idempotent handlers; what “exactly-once” covers in Kafka, SQS FIFO, JetStream, Pub/Sub and Service Bus.',
    interaction: 'B',
  },
  {
    id: 'failures',
    heading: 'Poison messages and overload',
    goals: [3],
    draft:
      'A malformed scan from buggy firmware: retry forever, retry then dead-letter, or skip. Head-of-line blocking in an ordered partition, and what a dead-letter queue does to a parcel’s order. Backpressure at peak season: lag, queue depth, a disconnected slow consumer.',
    interaction: 'A',
    channel: {
      preset: 'poison',
      predict:
        'One scan cannot be processed. On a log, which later scans wait behind it, and what changes with a dead-letter topic?',
    },
  },
  {
    id: 'saga',
    heading: 'Reroute as a saga',
    goals: [4, 0],
    draft:
      'Cancel the route, assign a courier, notify the customer, charge the fee; courier assignment fails. Choreography with events against orchestration with commands, compensations, and the REROUTE_PENDING status that other services see meanwhile.',
    interaction: 'C',
  },
  {
    id: 'brokers',
    heading: 'The brokers',
    goals: [5],
    draft:
      'One fact sheet per broker in the same shape, grouped by model: logs (Kafka and MSK, Kinesis, Pulsar, Redis Streams), queues and brokers (RabbitMQ, SQS, Azure Service Bus), push and routing (SNS, EventBridge, Google Pub/Sub, NATS), event store (KurrentDB).',
    reference: true,
    extra: 'sheet',
  },
  {
    id: 'choosing',
    heading: 'Choosing for the parcel system',
    goals: [5],
    draft:
      'The comparison table, then three decisions worked through: scan ingestion, reroute commands, and the parcel history as the system of record, each with a runner-up and why it lost.',
    reference: true,
    extra: 'table',
  },
  {
    id: 'pitfalls',
    heading: 'Pitfalls',
    goals: [0, 1, 2, 3, 6],
    draft:
      'Kafka as an event store; exactly-once end to end; ordering per topic; a dead-letter queue without an order cost; commands on fan-out topics; push assumed faster than pull; replay re-triggering side effects; renaming a field in place.',
  },
  {
    id: 'sources',
    heading: 'Sources and versions',
    goals: [],
    draft: 'Primary sources per section, and the versions each fact was checked against.',
    reference: true,
  },
]

export const INTERACTION_NAMES: Record<InteractionId, string> = {
  A: 'Scan channel',
  B: 'Crash point (not in the mockup)',
  C: 'Reroute saga (not in the mockup)',
}

/** One sample fact sheet in the fixed shape. */
export const SAMPLE_SHEET = {
  name: 'Apache Kafka',
  version: '4.4',
  rows: [
    ['Model', 'Partitioned, replicated log; queue semantics through share groups (since 4.2)'],
    ['Retention', 'By time or size per topic, or compaction to the latest value per key; tiered storage'],
    ['Ordering scope', 'Partition'],
    ['Delivery', 'At-least-once; exactly-once for read-process-write inside Kafka with transactions'],
    ['Consumers', 'Pull; consumer groups (one member per partition); share groups (per-record acks)'],
    ['Replay', 'Reset a group’s offsets to a time or offset'],
    ['Routing', 'Topic and key only'],
    ['Scaling unit', 'Partition'],
    ['Operations', 'Brokers plus a KRaft controller quorum; heavy for small teams'],
    ['Managed', 'Amazon MSK, Confluent Cloud, Aiven; Azure Event Hubs speaks the protocol'],
    ['Parcel fit', 'Scan ingestion: yes. Parcel history as system of record: no conditional append per parcel'],
  ] as [string, string][],
}

/** Brokers and dimensions the full comparison table will have. */
export const TABLE_FULL = { brokers: 14, dimensions: 11 }

export const TABLE_COLUMNS = ['Model', 'Ordering', 'Replay', 'Routing', 'Schema registry'] as const

/** A slice of the comparison table; the build has every broker and every dimension. */
export const SAMPLE_TABLE: { broker: string; cells: string[] }[] = [
  {
    broker: 'Kafka',
    cells: ['Log', 'Partition', 'Offset or time', 'Topic, key', 'External (Confluent, Apicurio, Glue)'],
  },
  { broker: 'RabbitMQ', cells: ['Queues + streams', 'Queue; stream', 'Streams only', 'Exchanges', 'None'] },
  { broker: 'SQS FIFO', cells: ['Queue', 'Message group', 'No', 'None', 'None'] },
  {
    broker: 'EventBridge',
    cells: ['Event router', 'None', 'Archive, unordered', 'Content patterns', 'Built in, with discovery'],
  },
  {
    broker: 'KurrentDB',
    cells: ['Event store', 'Stream; $all', 'From any revision', 'Streams, indexes', 'To verify for 26.x'],
  },
  {
    broker: 'Pulsar',
    cells: ['Log + queue', 'Partition; key', 'Cursor reset', 'Topic; regex subscription', 'Built in'],
  },
]

export const GUIDE_SECTIONS = SECTIONS.filter((s) => !s.reference)
export const REFERENCE_SECTIONS = SECTIONS.filter((s) => s.reference)
/** A section that uses the scan channel, so its `channel` is set. */
export type ChannelSection = Section & { channel: NonNullable<Section['channel']> }
const hasChannel = (s: Section): s is ChannelSection => s.channel !== undefined
/** Where scrolling layouts place the one scan channel: the first interaction A section. */
export const CHANNEL_HOME = SECTIONS.find(hasChannel)!
