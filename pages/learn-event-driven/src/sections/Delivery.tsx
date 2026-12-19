import { CrashPoint } from '../sim/CrashPoint'
import { Ext, Link } from './Link'
import { DataTable } from '../Table'

const EXACTLY_ONCE = [
  {
    broker: 'Kafka',
    feature: 'Idempotent producer, transactions',
    covers: 'Producer retries within one session; consume, produce and offset commit as one atomic step inside Kafka.',
    notCovered: 'Any effect outside Kafka: the database row, the SMS, a call to another API.',
    url: 'https://kafka.apache.org/42/design/design/',
  },
  {
    broker: 'SQS FIFO',
    feature: 'Deduplication id, 5 minutes',
    covers: 'A repeated send with the same id within 5 minutes is stored once.',
    notCovered: 'A message received again because the consumer did not delete it before the visibility timeout.',
    url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html',
  },
  {
    broker: 'NATS JetStream',
    feature: 'Nats-Msg-Id, double ack',
    covers:
      'A repeated publish with the same id within the duplicate window (2 minutes by default) is stored once; a double ack confirms the server saw the acknowledgement.',
    notCovered:
      'Redelivery after a crash before the acknowledgement. JetStream itself calls its delivery at-least-once.',
    url: 'https://docs.nats.io/nats-concepts/jetstream/streams',
  },
  {
    broker: 'Google Pub/Sub',
    feature: 'Exactly-once delivery',
    covers: 'No redelivery after a successful acknowledgement, on pull subscriptions within one region.',
    notCovered: 'Work the subscriber did before acknowledging, and duplicates the publisher sent.',
    url: 'https://docs.cloud.google.com/pubsub/docs/exactly-once-delivery',
  },
  {
    broker: 'Azure Service Bus',
    feature: 'Duplicate detection',
    covers: 'A repeated MessageId within the window (10 minutes by default) is dropped.',
    notCovered: 'Redelivery to a receiver whose lock expired or that abandoned the message.',
    url: 'https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection',
  },
  {
    broker: 'KurrentDB',
    feature: 'Expected revision, event ids',
    covers:
      'An append made against a stale revision fails instead of writing twice; retrying an append with the same event ids and expected revision does not write a duplicate.',
    notCovered: 'Side effects of subscribers, which receive events at least once.',
    url: 'https://docs.kurrent.io/clients/node/v1.3/appending-events',
  },
] as const

export function Delivery() {
  return (
    <>
      <p>
        Follow one <code>ParcelDelivered</code> from the parcel service to the customer’s phone. It passes four places
        where a process can die: between the parcel service’s commit and its publish, and inside the notification
        service between receiving, writing its row, sending the SMS and{' '}
        <Link to="why-messages/messages">acknowledging</Link>. Where the acknowledgement sits decides which failure you
        get:
      </p>
      <dl className="terms">
        <div>
          <dt>At-most-once</dt>
          <dd>Acknowledge first, then work. A crash loses the message.</dd>
        </div>
        <div>
          <dt>At-least-once</dt>
          <dd>Work first, then acknowledge. A crash in between means redelivery and a second run.</dd>
        </div>
        <div>
          <dt>Effectively once</dt>
          <dd>At-least-once delivery plus a handler that turns the second run into a no-op.</dd>
        </div>
      </dl>
      <p>The three fixes each close a different gap:</p>
      <dl className="terms">
        <div>
          <dt>Transactional outbox</dt>
          <dd>
            The producer writes the event to an <code>outbox</code> table in the same transaction as its state, and a
            relay publishes it afterwards. The event can no longer be lost, but the relay can publish it twice (
            <Ext href="https://microservices.io/patterns/data/transactional-outbox.html">microservices.io</Ext>).
          </dd>
        </div>
        <div>
          <dt>Inbox</dt>
          <dd>
            The consumer records the event id in the transaction that applies the effect, and skips an id it has seen.
            It makes database effects idempotent, and only those. If the inbox row commits before an outside effect such
            as an SMS, a crash between the two loses that effect: the redelivered event is skipped.
          </dd>
        </div>
        <div>
          <dt>Idempotent handler</dt>
          <dd>
            An effect that is safe to repeat: setting a value instead of adding, or passing the event id as an
            idempotency key to an API that honours one. It is the only fix for effects outside your database.
          </dd>
        </div>
      </dl>

      <h3 id="crash-point">Where the duplicate comes from</h3>
      <CrashPoint prediction="The handler sends the SMS and dies before it acknowledges. How many SMS does the customer get, and which of inbox and idempotency key prevents the second one?" />

      <h3 id="exactly-once">What “exactly-once” covers, per product</h3>
      <p>
        Every product that says exactly-once means a scope: usually one hop, within a time window, or inside the broker.
        Once you name the scope, the claim and the folk wisdom that exactly-once delivery is impossible stop
        contradicting each other.
      </p>
      <DataTable
        caption="The scope of each “exactly-once” feature"
        columns={['Broker', 'Feature', 'Covers', 'Does not cover']}
        rows={EXACTLY_ONCE.map((e) => ({
          key: e.broker,
          header: <Ext href={e.url}>{e.broker}</Ext>,
          cells: [e.feature, e.covers, e.notCovered],
        }))}
      />
      <p>
        In every row the SMS sits outside the scope. Kafka transactions help when the notification service’s output is
        another Kafka topic; they do nothing for a text message. Design consumers for at-least-once and make them
        idempotent, whatever the broker promises. Replaying a log is the same situation in bulk: every consumer with a
        side effect runs it again unless it separates rebuilding state from reacting (
        <Link to="pitfalls">Pitfalls</Link>).
      </p>
    </>
  )
}
