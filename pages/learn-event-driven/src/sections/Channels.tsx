import { ScanChannel } from '../sim/ScanChannel'
import { Ext, Link } from './Link'
import { DataTable } from '../Table'

const AXES = [
  [
    'Queue',
    'Yes, on acknowledgement',
    'No: each message goes to one consumer',
    'No',
    'SQS, RabbitMQ queues, Service Bus queues',
  ],
  [
    'Log',
    'No; retention decides',
    'Yes: every group keeps its own position',
    'Yes, within retention',
    'Kafka, Kinesis, Pulsar, JetStream, RabbitMQ streams',
  ],
  ['Pub/sub, no storage', 'Nothing is kept', 'Yes, if connected right now', 'No', 'Core NATS, Redis Pub/Sub'],
  [
    'Pub/sub, durable subscriptions',
    'Per subscription, on acknowledgement',
    'Yes: a queue per subscription',
    'Google Pub/Sub by seek; SNS to SQS only for FIFO topics, from their archive; Service Bus not at all',
    'Google Pub/Sub, SNS to SQS, Service Bus topics',
  ],
] as const

export function Channels() {
  return (
    <>
      <p>
        Queue, log and topic are product labels, and the products blur them on purpose. Three questions sort any channel
        instead:
      </p>
      <DataTable
        caption="Three questions that sort any channel"
        className="axes"
        columns={[
          'Channel',
          'Does reading delete it?',
          'Does every subscriber get a copy?',
          'Can it be read again?',
          'Examples',
        ]}
        rows={AXES.map(([name, ...cells]) => ({ key: name, header: name, cells }))}
      />

      <h3 id="consumers">Who gets which message</h3>
      <dl className="terms">
        <div>
          <dt>Competing consumers</dt>
          <dd>
            Several workers read one queue; any free worker takes the next message. Work scales per message, and order
            across workers is lost unless the broker locks a key to one worker at a time (SQS FIFO message groups,
            Service Bus sessions, Pulsar Key_Shared).
          </dd>
        </div>
        <div>
          <dt>Consumer group</dt>
          <dd>
            Kafka’s way: each partition belongs to one member of the group. Order holds per partition, and parallelism
            stops at the partition count: a fourth member on a three-partition topic sits idle.
          </dd>
        </div>
        <div>
          <dt>Share group</dt>
          <dd>
            Kafka’s queue (since 4.2,{' '}
            <Ext href="https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka">KIP-932</Ext>):
            the records of one partition go to many consumers, each record acknowledged on its own. More consumers than
            partitions is fine; order is not kept.
          </dd>
        </div>
        <div>
          <dt>Fan-out</dt>
          <dd>
            Every subscriber gets every message. On a log that is another consumer group with its own offsets; a queue
            broker needs one queue per subscriber behind an exchange or topic.
          </dd>
        </div>
      </dl>

      <h3 id="late">Offline and late consumers</h3>
      <p>
        What a consumer that was away can still read is the clearest difference between the models. On a log its group’s
        offset waits, and a new group can start from the earliest retained record (in Kafka, only if told to: the
        default for a new group is the latest offset). On a queue, unacknowledged messages wait until a consumer takes
        them, but an acknowledged message is deleted, so a reader that joins later never sees it. Durable pub/sub works
        like a queue per subscription. Pub/sub without storage delivers only to whoever is connected at that moment.
      </p>
      <p>
        Retention is a time or size limit on a log, independent of reading. A data team that wants last week’s scans
        needs a retention of more than a week; a consumer that falls further behind than the retention loses records
        silently (<Link to="failures/backpressure">Poison messages and overload</Link>).
      </p>

      <ScanChannel
        preset="late"
        prediction="The data team starts reading a day after the scans were published. What does it get from a queue, and what from a log?"
      />

      <h3 id="push-pull">Push and pull</h3>
      <p>
        Pull consumers ask for the next batch when they have capacity (Kafka, Kinesis, SQS, JetStream pull consumers);
        push consumers are sent messages as they arrive (RabbitMQ <code>basic.consume</code>, SNS, EventBridge, Google
        Pub/Sub push). Push is not faster by nature: a long poll returns as soon as a message arrives. The difference is
        where flow control lives. A push consumer must be able to say “stop”, which is what RabbitMQ’s prefetch limit
        and Pulsar’s flow permits do; a pull consumer sets its own pace, which{' '}
        <Ext href="https://kafka.apache.org/42/design/design/">Kafka’s design notes</Ext> give as the reason it pulls.
      </p>
    </>
  )
}
