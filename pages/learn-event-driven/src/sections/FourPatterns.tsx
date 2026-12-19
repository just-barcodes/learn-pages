import { Ext, Link } from './Link'
import { Wire } from './Wire'
import { DataTable } from '../Table'

const PATTERNS = [
  {
    name: 'Event notification',
    billingGets: 'ParcelDelivered{parcelId}, then GET /parcels/P-4711 for the weight.',
    coupling: 'Billing to the parcel API at run time. The flow exists only as the sum of subscriptions and calls.',
    whenParcelServiceDown: 'Billing cannot invoice; it retries later or fails.',
  },
  {
    name: 'Event-carried state transfer',
    billingGets: 'ParcelDelivered{parcelId, weightGrams, serviceLevel, …}. Billing keeps its own copy.',
    coupling:
      'Billing to the event schema, which is now a larger contract. The copy is eventually consistent (it lags behind the parcel service).',
    whenParcelServiceDown: 'Billing keeps invoicing from its copy.',
  },
  {
    name: 'Event sourcing',
    billingGets: 'Nothing changes for Billing. The parcel service stores parcel P-4711 as its list of events.',
    coupling:
      'Nothing outside the service, unless it publishes those internal events; then readers depend on its internal model.',
    whenParcelServiceDown: 'Not a question of availability: it is how the parcel service stores its own state.',
  },
  {
    name: 'CQRS read model',
    billingGets: 'A “deliveries to invoice” view built from the events, separate from the model that takes writes.',
    coupling: 'The view to the event schema. Reads lag behind writes.',
    whenParcelServiceDown: 'The view still answers, with data as of the last event it saw; writes fail.',
  },
] as const

const STREAM = [
  ['0', 'ParcelRegistered', '{"weightGrams":1200,"to":"3011 Bern"}'],
  ['1', 'ParcelScanned', '{"depot":"ZRH"}'],
  ['2', 'ParcelScanned', '{"depot":"BRN"}'],
  ['3', 'DeliveryAttemptFailed', '{"reason":"RECIPIENT_ABSENT"}'],
  ['4', 'ParcelScanned', '{"depot":"BRN"}'],
] as const

export function FourPatterns() {
  return (
    <>
      <p>
        <Ext href="https://martinfowler.com/articles/201701-event-driven.html">Fowler</Ext> lists four patterns that all
        get called event-driven. They answer different questions and can all appear in one system. Here is the same
        delivery under each, seen from Billing, which needs the parcel’s weight to invoice it.
      </p>
      <DataTable
        caption="One delivery under each pattern, seen from Billing"
        className="patterns"
        columns={['Pattern', 'What Billing gets', 'What it couples', 'Parcel service down']}
        rows={PATTERNS.map((p) => ({
          key: p.name,
          header: p.name,
          cells: [p.billingGets, p.coupling, p.whenParcelServiceDown],
        }))}
      />
      <p>
        The first two are a trade-off for every event you publish: a thin event keeps the contract small and makes
        readers call back; a fat event frees readers from the publisher at the price of a bigger contract and stale
        copies. Neither is right in general. Ask what must keep working when the publisher is down, and how often the
        carried fields change.
      </p>

      <h3 id="event-sourcing">Event sourcing: the history is the state</h3>
      <p>
        In <Ext href="https://martinfowler.com/eaaDev/EventSourcing.html">event sourcing</Ext> the parcel service stores
        no status column. It stores the parcel’s events in a stream of its own and computes the state by folding them in
        order:
      </p>
      <Wire
        label="The events of parcel P-4711"
        lines={[
          { comment: '# stream parcel-P-4711' },
          ...STREAM.map(([rev, type, data]) => `${rev}  ${type.padEnd(22)}${data}`),
          '',
          'state = events.reduce(apply, emptyParcel)',
          { comment: '// { status: "IN_TRANSIT", attempts: 1, lastDepot: "BRN", weightGrams: 1200 }' },
          '',
          'append("parcel-P-4711", [ParcelDelivered], expectedRevision: 4)',
          { comment: '// fails if a courier app appended revision 5 first: the writer reloads and decides again' },
        ]}
      />
      <p>That example names what an event store must do, and it is why an ordinary log is a poor fit:</p>
      <ul>
        <li>hold one stream per entity, cheaply enough to have millions;</li>
        <li>read one entity’s events quickly, from the start;</li>
        <li>append only if the stream is still at the revision the writer read (optimistic concurrency);</li>
        <li>keep everything, forever, because the events are the record.</li>
      </ul>
      <p>
        A Kafka topic meets only the last: partitions are too costly to have one per parcel, reading one key means
        scanning its partition, and there is no append at an expected revision.{' '}
        <Link to="brokers/kurrentdb">KurrentDB</Link> is built for all four. Event sourcing is a storage choice inside
        one service; publishing those internal events to other teams is a separate decision, and usually a different,
        more stable event.
      </p>

      <h3 id="cqrs">CQRS</h3>
      <p>
        <Ext href="https://martinfowler.com/bliki/CQRS.html">CQRS</Ext> splits the model that takes writes from the
        models that answer reads. It needs neither event sourcing nor a broker, but projections over events are a
        natural way to build read models: the “parcels per depot” view consumes scans and deliveries and keeps a count
        per depot. Because a projection is derived, you can delete it and rebuild it by replaying the events, if the
        events are still there (<Link to="channels">Queues, logs and pub/sub</Link>) and still readable (
        <Link to="schemas">Changing an event’s shape</Link>).
      </p>
    </>
  )
}
