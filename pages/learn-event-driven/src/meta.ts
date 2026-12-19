// Page framing shown in the opening: title, audience, versions, scope and the learning goals.
// Title and audience come from page.json, which the landing page also reads.
import pageMeta from '../page.json' with { type: 'json' }

export const TITLE = pageMeta.title

export const AUDIENCE = pageMeta.audience

export const VERSIONS =
  'Covers Kafka 4.4, RabbitMQ 4.4, NATS 2.15, KurrentDB 26.1, Pulsar 5.0, Redis 8.4, Debezium 3.8 and the Snowflake Connector for Kafka (v4); AWS, Azure, Google and Snowflake services as documented in December 2026.'

export const GOALS = [
  'Explain why services exchange messages through a broker instead of calling each other directly and which kinds of coupling that loosens or keeps, and tell an event, a command and a query apart.',
  'Classify a message (event, command, document) and a design (event notification, event-carried state transfer, event sourcing, CQRS), and say what each choice couples.',
  'Predict which consumer receives which messages for a queue, a log and pub/sub, with competing consumers, consumer groups, share groups and fan-out, including a consumer that was offline or joins late.',
  'Evolve an event’s schema without breaking consumers or replay: choose a compatibility mode for the upgrade order, use a schema registry, and handle old events with upcasting or versioned event types.',
  'Choose a partition key and predict ordering, parallelism, hot partitions, poison-message blocking, dead-letter behaviour and backpressure for a given broker setup.',
  'Trace one message through publish, process and acknowledge, name where loss and duplicates arise, and pick the fix (outbox, inbox, idempotent handler); state what each product’s “exactly-once” actually covers.',
  'Design a multi-step business process as a saga, choreographed or orchestrated, with compensations, and argue the choice.',
  'Explain how change data capture streams a database’s changes through a log broker into a warehouse, and how a stream of row changes differs from business events.',
  'Shortlist brokers for a use case from its requirements (model, ordering scope, delivery, replay, routing, scaling unit, operations) and justify the pick.',
]
