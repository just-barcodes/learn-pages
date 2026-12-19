import { ScanChannel } from '../sim/ScanChannel'
import { Ext, Link } from './Link'
import { DataTable } from '../Table'

const SCOPES = [
  ['Kafka, Pulsar', 'Partition', 'Record key'],
  ['Kinesis', 'Shard', 'Partition key'],
  ['SQS FIFO, SNS FIFO', 'Message group', 'MessageGroupId'],
  ['Azure Service Bus', 'Session', 'SessionId'],
  ['Google Pub/Sub', 'Ordering key, one region', 'Ordering key'],
  ['NATS JetStream', 'Stream', 'Subject the stream captures'],
  ['KurrentDB', 'Stream', 'Stream name'],
  ['RabbitMQ', 'Queue with one consumer; super stream partition', 'Routing key'],
] as const

export function Ordering() {
  return (
    <>
      <p>
        No broker keeps one total order at scale. Order holds inside one unit, and the producer chooses the unit with a
        key:
      </p>
      <DataTable
        caption="Where order holds, per broker"
        columns={['Broker', 'Order holds per', 'Chosen by']}
        rows={SCOPES.map(([broker, scope, key]) => ({ key: broker, header: broker, cells: [scope, key] }))}
      />
      <p>
        Delivery order is not processing order. A unit is processed in order only while one consumer handles it at a
        time, which is what a consumer group, a message group or a session enforces and what competing consumers and
        Kafka share groups give up.
      </p>

      <h3 id="keys">Choosing the key</h3>
      <p>
        The key decides which order you keep and how the load spreads. Keyed by <code>parcelId</code>, one parcel’s
        scans stay in order and parcels interleave freely; with many parcels the load spreads evenly. Keyed by{' '}
        <code>depot</code>, every scan at one depot stays in order, which nobody needs, and the busiest hub fills one
        partition with 6 of 12 scans while the others hold 4 and 2: a hot partition, whose consumer sets the pace for
        the whole depot. Without a key, records spread over all partitions (in Kafka, a batch at a time), the load evens
        out and no parcel keeps its order. Parallelism is bought with partitions: a consumer group with more members
        than partitions leaves the extra members idle, and partitions are hard to take back.
      </p>
      <ScanChannel
        preset="depot"
        prediction="Scans are keyed by depot. Which partition runs hot, and does one parcel’s order survive?"
      />

      <h3 id="breaks">How order breaks anyway</h3>
      <ul>
        <li>
          <strong>More partitions.</strong> Adding partitions changes which partition a key maps to for new records and
          does not move old ones (
          <Ext href="https://kafka.apache.org/42/operations/basic-kafka-operations/">Kafka operations</Ext>). For a
          while a parcel’s scans sit in two partitions, read by two consumers.
        </li>
        <li>
          <strong>Producer retries.</strong> A batch that is retried after a later one succeeded lands behind it.
          Kafka’s idempotent producer, on by default, keeps order with up to 5 requests in flight.
        </li>
        <li>
          <strong>Redelivery.</strong> On a queue with several consumers a redelivered message comes back after later
          ones (<Ext href="https://www.rabbitmq.com/docs/queues">RabbitMQ: message ordering</Ext>).
        </li>
        <li>
          <strong>Threads inside a consumer.</strong> A consumer that hands a batch to a thread pool has thrown order
          away itself.
        </li>
      </ul>
      <p>
        Scans from a scanner that was offline arrive late, out of event-time order, whatever the broker does. Ordering
        by arrival is the broker’s job; ordering by when something happened is the consumer’s, using the event’s own
        time (ETA ignores a scan older than the last one it applied). The price of strict order is head-of-line
        blocking, which <Link to="failures">Poison messages and overload</Link> shows.
      </p>
    </>
  )
}
