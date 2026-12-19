import { Ext, Link } from './Link'

export function Pitfalls() {
  return (
    <dl className="pitfalls">
      <div id="event-driven-means-one-thing">
        <dt>“Event-driven” names one design</dt>
        <dd>
          Notification, carried state, event sourcing and CQRS are independent choices with different couplings. Say
          which one you mean (<Link to="four-patterns">Four things called event-driven</Link>).
        </dd>
      </div>
      <div id="kafka-event-store">
        <dt>Using Kafka means event sourcing, and Kafka is an event store</dt>
        <dd>
          Publishing events to a log is event streaming. Event sourcing needs a stream per entity and an append
          conditional on its version; Kafka has neither for a key (conditional publish,{' '}
          <Ext href="https://cwiki.apache.org/confluence/display/KAFKA/KIP-27+-+Conditional+Publish">KIP-27</Ext>, was
          never built). See <Link to="choosing/parcel-history">the parcel history decision</Link>.
        </dd>
      </div>
      <div id="transport-decides-meaning">
        <dt>The transport decides the meaning</dt>
        <dd>
          A command on a topic is still a command, and every subscriber executes it (
          <Link to="meaning/fan-out">fan-out</Link>).
        </dd>
      </div>
      <div id="exactly-once">
        <dt>Exactly-once holds end to end when the product says so</dt>
        <dd>
          Every product’s exactly-once has a scope, and effects outside the broker are never in it (
          <Link to="delivery/exactly-once">what each covers</Link>).
        </dd>
      </div>
      <div id="order-per-topic">
        <dt>Order holds across a whole topic or queue</dt>
        <dd>
          It holds only inside one ordering unit (a partition, message group, session, stream, or a queue with one
          consumer), and only while one consumer processes that unit at a time (
          <Link to="ordering">Ordering and partitions</Link>).
        </dd>
      </div>
      <div id="scaling-is-free">
        <dt>Adding consumers or partitions is free</dt>
        <dd>
          Consumers beyond the partition count sit idle; new partitions move keys and split a key’s history across two
          partitions.
        </dd>
      </div>
      <div id="dlq-free">
        <dt>A dead-letter queue fixes poison messages without side effects</dt>
        <dd>
          It unblocks the channel and breaks the order for that key (
          <Link to="failures">Poison messages and overload</Link>).
        </dd>
      </div>
      <div id="push-faster">
        <dt>Push is faster than pull</dt>
        <dd>
          A long poll returns as soon as a message arrives. The difference is who controls the flow (
          <Link to="channels/push-pull">push and pull</Link>).
        </dd>
      </div>
      <div id="replay-side-effects">
        <dt>Replay only rebuilds state</dt>
        <dd>
          Replay runs the side effects of every consumer it reaches: resetting the SMS consumer’s offsets, or replaying
          an EventBridge archive onto a bus whose rules reach the SMS sender, sends the SMS again. Rebuild projections
          in a separate consumer group with no side effects, or mark replayed events and skip side effects.
        </dd>
      </div>
      <div id="rename-in-place">
        <dt>Renaming a field is a small change</dt>
        <dd>
          To every reader of old events it is a removed field and a new one. Rename in two compatible steps, and upcast
          old events in an event store (<Link to="schemas">Changing an event’s shape</Link>).
        </dd>
      </div>
    </dl>
  )
}
