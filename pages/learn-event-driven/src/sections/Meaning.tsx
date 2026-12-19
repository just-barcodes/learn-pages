import { Ext, Link } from './Link'
import { Wire } from './Wire'

const KINDS = [
  {
    kind: 'event',
    name: 'ParcelDelivered',
    body: '{ "parcelId": "P-4711", "deliveredAt": "2026-12-18T10:42:07Z", "depotId": "BSL" }',
    rows: [
      ['Says', 'Something happened. Past tense.'],
      ['Contract owned by', 'The publisher, the parcel service.'],
      ['Receivers', 'Any number; the publisher does not know them.'],
      ['Can a receiver refuse it?', 'No. It can only ignore it.'],
    ],
  },
  {
    kind: 'command',
    name: 'RerouteParcel',
    body: '{ "parcelId": "P-4711", "newAddress": "Bahnhofstrasse 1, 8001 Zürich", "requestedBy": "agent-31" }',
    rows: [
      ['Says', 'Please do this. Imperative.'],
      ['Contract owned by', 'The handler, the parcel service.'],
      ['Receivers', 'Exactly one handler.'],
      ['Can a receiver refuse it?', 'Yes: the parcel may already be out for delivery.'],
    ],
  },
  {
    kind: 'document',
    name: 'Parcel',
    body: '{ "parcelId": "P-4711", "status": "IN_TRANSIT", "weightGrams": 1200, "serviceLevel": "PRIORITY", … }',
    rows: [
      ['Says', 'Here is the current state. No verb.'],
      ['Contract owned by', 'The publisher.'],
      ['Receivers', 'Anyone who keeps a copy.'],
      ['Can a receiver refuse it?', 'No. It decides what to do with the data.'],
    ],
  },
] as const

export function Meaning() {
  return (
    <>
      <p>
        Hohpe and Woolf name three intents a message can carry:{' '}
        <Ext href="https://www.enterpriseintegrationpatterns.com/patterns/messaging/EventMessage.html">event</Ext>,{' '}
        <Ext href="https://www.enterpriseintegrationpatterns.com/patterns/messaging/CommandMessage.html">command</Ext>{' '}
        and{' '}
        <Ext href="https://www.enterpriseintegrationpatterns.com/patterns/messaging/DocumentMessage.html">document</Ext>
        . The intent is part of the contract between teams. It decides who owns the schema, who may say no and what
        happens when more than one service receives the message. This page keeps queries apart from these three: a query
        asks for an answer, so services usually handle it with a direct call.
      </p>
      <div className="kind-grid">
        {KINDS.map((k) => (
          <article
            key={k.kind}
            className={`label-card kind-card kind-card--${k.kind}`}
            aria-label={`${k.kind}: ${k.name}`}
          >
            <p className="kind-head">
              <span className="kind-tag">{k.kind}</span> <code>{k.name}</code>
            </p>
            <pre className="wire">{k.body}</pre>
            <dl>
              {k.rows.map(([dt, dd]) => (
                <div key={dt}>
                  <dt>{dt}</dt>
                  <dd>{dd}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>

      <h3 id="fan-out">What fan-out does to a command</h3>
      <p>
        The transport does not change the meaning. Say the courier app publishes <code>ScheduleRedelivery</code> to a
        topic that both the depot planner and the courier dispatch service subscribe to. Each subscriber treats it as an
        order addressed to itself, and the parcel gets two delivery slots. A queue would have delivered it once, but the
        real fault is the kind of message: it tells someone what to do without saying who.
      </p>
      <p>Two fixes, depending on what the sender means:</p>
      <ul>
        <li>
          To report a fact: publish <code>DeliveryAttemptFailed{'{parcelId, reason}'}</code> and let each subscriber
          decide its own reaction. The planner books a slot; dispatch ignores it.
        </li>
        <li>
          To ask one service to act: send the command to that service’s queue. Only one handler reads it, and the sender
          can wait for a reply.
        </li>
      </ul>
      <p>
        Renaming alone does not help. <code>ParcelNeedsRedelivery</code> sounds like an event but is still a command:
        the sender expects a particular reaction, so it stays coupled to its receiver.{' '}
        <Ext href="https://martinfowler.com/articles/201701-event-driven.html">Fowler</Ext> calls this out as the common
        way an event-driven design hides a call.
      </p>

      <h3 id="envelope">The envelope</h3>
      <p>
        <Ext href="https://github.com/cloudevents/spec/blob/main/cloudevents/spec.md">CloudEvents</Ext> standardises the
        metadata around the body, so that a router or a deduplicating consumer does not have to parse the body. In its
        Kafka binding, binary mode, the attributes travel as headers with a <code>ce_</code> prefix; on HTTP and NATS
        the prefix is <code>ce-</code>. The pair <code>ce_source</code> and <code>ce_id</code> identifies one event,
        which makes it the key for deduplication (<Link to="delivery">Lost and duplicate messages</Link>).
      </p>
      <Wire
        label="A ParcelDelivered record on the wire"
        lines={[
          { comment: '# topic parcel-events, partition 2, offset 18233' },
          'key             P-4711',
          'ce_specversion  1.0',
          'ce_type         ParcelDelivered',
          'ce_source       /services/parcel',
          'ce_id           4f1c2a9e-1d55-4c1e-9a52-0b6f2a7d3e10',
          'ce_time         2026-12-18T10:42:07Z',
          'content-type    application/json',
          '',
          '{"parcelId":"P-4711","deliveredAt":"2026-12-18T10:42:07Z","depotId":"BSL"}',
        ]}
      />
    </>
  )
}
