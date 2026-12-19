import { ScanChannel } from '../sim/ScanChannel'
import { Ext, Link } from './Link'
import { DataTable } from '../Table'

const DEAD_LETTER = [
  ['SQS', 'After maxReceiveCount receives, to a dead-letter queue; redrive moves messages back.'],
  ['RabbitMQ quorum queues', 'After the delivery limit (20 by default), dropped or sent to a dead-letter exchange.'],
  ['Azure Service Bus', 'After MaxDeliveryCount (10 by default), to the built-in dead-letter subqueue.'],
  ['Google Pub/Sub', 'After 5 to 100 attempts, to a dead-letter topic, best effort.'],
  [
    'EventBridge',
    'After 24 hours or 185 attempts by default, to a dead-letter queue if one is set; otherwise dropped.',
  ],
  [
    'NATS JetStream',
    'After MaxDeliver, redelivery stops and the server publishes an advisory; there is no dead-letter queue, and the message stays in the stream.',
  ],
  ['Kafka share groups', 'After 5 delivery attempts by default, the record is archived and skipped.'],
  [
    'Kafka consumer groups, Kinesis',
    'Nothing built in: the consumer publishes to a dead-letter topic itself and moves past the record.',
  ],
] as const

const PRESSURE = [
  {
    model: 'Log (Kafka, Kinesis)',
    absorbs: 'Lag: records pile up on disk and consumers fall behind.',
    limit: 'Retention. A consumer further behind than the retention loses records without an error.',
    pushback:
      'Not on consumer lag. Producers meet broker limits instead: Kafka producer quotas, a Kinesis shard’s write limit.',
  },
  {
    model: 'Queue (RabbitMQ)',
    absorbs: 'Depth: the queue grows in memory and on disk.',
    limit: 'Memory and disk alarms, length limits.',
    pushback: 'The broker blocks publishing connections until the alarm clears.',
  },
  {
    model: 'Pub/sub without storage (Core NATS)',
    absorbs: 'Nothing: there is no buffer beyond the connection.',
    limit: 'The client’s pending buffer.',
    pushback: 'The slow client loses messages and, past a limit, its connection.',
  },
] as const

export function Failures() {
  return (
    <>
      <p>
        A scanner with buggy firmware sends a scan the notification service cannot parse. It fails on every attempt: a
        poison message. Three policies, and what each costs:
      </p>
      <dl className="terms">
        <div>
          <dt>Retry forever</dt>
          <dd>
            Nothing is lost. On an ordered channel, everything behind it waits: every parcel in that partition, message
            group or session stops. That is head-of-line blocking, the price of order.
          </dd>
        </div>
        <div>
          <dt>Retry, then dead-letter</dt>
          <dd>
            The channel moves on, and the poison message waits aside for a human or a fix. Its parcel now misses one
            scan while its later scans are processed. AWS advises against a dead-letter queue on a FIFO queue when the
            exact order must hold (
            <Ext href="https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html">
              SQS dead-letter queues
            </Ext>
            ).
          </dd>
        </div>
        <div>
          <dt>Skip</dt>
          <dd>Log it and acknowledge. Honest only when the message is worthless.</dd>
        </div>
      </dl>
      <p>
        Between dead-lettering and blocking there is a middle way: park the bad message and every later message with the
        same key, and let other keys continue. Few brokers do this for you.
      </p>
      <h3 id="poison-scan">A poison scan on the board</h3>
      <ScanChannel
        preset="poison"
        prediction="One scan cannot be processed. On a log, which later scans wait behind it, and what changes with a dead-letter topic or a share group?"
      />

      <h3 id="dead-letters">Where dead letters go</h3>
      <DataTable
        caption="What each broker does after the last attempt"
        rows={DEAD_LETTER.map(([broker, how]) => ({ key: broker, header: broker, cells: [how] }))}
      />

      <h3 id="backpressure">Overload at peak season</h3>
      <p>
        In December the scanners publish three times the usual volume and the notification service cannot keep up. Every
        model absorbs that somewhere, and the limit shows up differently in each:
      </p>
      <ul className="pressure">
        {PRESSURE.map((p) => (
          <li key={p.model} className="pressure-col">
            <h4>{p.model}</h4>
            <dl>
              <div>
                <dt>Absorbs it as</dt>
                <dd>{p.absorbs}</dd>
              </div>
              <div>
                <dt>Until</dt>
                <dd>{p.limit}</dd>
              </div>
              <div>
                <dt>Pushes back by</dt>
                <dd>{p.pushback}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <p>
        On the consumer side, a prefetch or in-flight limit (RabbitMQ <code>basic.qos</code>, JetStream{' '}
        <code>MaxAckPending</code>, Google Pub/Sub flow control) bounds how much a slow consumer holds. Watch lag
        against retention on a log and depth on a queue; both rise before anything breaks. Sources:{' '}
        <Ext href="https://www.rabbitmq.com/docs/alarms">RabbitMQ alarms</Ext>,{' '}
        <Ext href="https://docs.nats.io/running-a-nats-service/nats_admin/slow_consumers">NATS slow consumers</Ext>,{' '}
        <Ext href="https://kafka.apache.org/42/design/design/">Kafka quotas</Ext>,{' '}
        <Ext href="https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html">Kinesis limits</Ext>.
        The broker fact sheets: <Link to="brokers">The brokers</Link>.
      </p>
    </>
  )
}
