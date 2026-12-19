import { useState } from 'react'
import {
  BROKERS,
  DIMENSIONS,
  brokersWithAllTraits,
  filterSummary,
  TABLE_DIMENSIONS,
  TRAITS,
  type Trait,
} from '../brokers'
import { Link } from './Link'
import { DataTable } from '../Table'

const labelOf = (key: string) => DIMENSIONS.find(([k]) => k === key)?.[1] ?? key

function ComparisonTable() {
  const [required, setRequired] = useState<Trait[]>([])
  const matches = new Set(brokersWithAllTraits(required).map((b) => b.id))
  const toggle = (t: Trait) => setRequired((r) => (r.includes(t) ? r.filter((x) => x !== t) : [...r, t]))
  return (
    <>
      <fieldset className="filter">
        <legend>Must have</legend>
        <div className="filter-options">
          {TRAITS.map((t) => (
            <label key={t.id}>
              <input type="checkbox" checked={required.includes(t.id)} onChange={() => toggle(t.id)} /> {t.label}
            </label>
          ))}
        </div>
        <p aria-live="polite" className="filter-count">
          {filterSummary({ ticked: required.length, matching: matches.size, total: BROKERS.length })}
        </p>
      </fieldset>
      <DataTable
        caption="Brokers compared"
        className="compare"
        columns={['Broker', ...TABLE_DIMENSIONS.map(labelOf)]}
        rows={BROKERS.map((b) => {
          const isMatch = matches.has(b.id)
          return {
            key: b.id,
            className: isMatch ? undefined : 'is-dimmed',
            header: (
              <>
                <Link to={`brokers/${b.id}`}>{b.name}</Link>
                {!isMatch && <span className="visually-hidden"> (does not match)</span>}
              </>
            ),
            cells: TABLE_DIMENSIONS.map((d) => b.short[d]),
          }
        })}
      />
    </>
  )
}

const DECISIONS = [
  {
    id: 'scan-ingestion',
    title: 'Scan ingestion',
    needs:
      'High volume, order per parcel, four teams reading independently, replay to recompute ETAs after a bug fix, late scans from offline scanners.',
    pick: 'A log keyed by parcel id: Kafka, run yourself or as MSK, Confluent Cloud or (by protocol) Event Hubs. Retention at least as long as the longest replay anyone needs.',
    runnerUp:
      'Kinesis on AWS when nobody should run a cluster. It loses on retention past a year and the smaller ecosystem of connectors and stream processors, and wins outright if the team wants no operations at all.',
    ruledOut:
      'SQS: no replay and no independent readers. EventBridge: no ordering and push only. Redis Streams: retention bounded by memory.',
  },
  {
    id: 'reroute-commands',
    title: 'Reroute commands',
    needs:
      'Low volume, one handler per command, order per parcel (a second reroute must not overtake the first), retries and a dead-letter queue, perhaps a delayed redelivery.',
    pick: 'A queue with ordered delivery. Per parcel: Service Bus sessions on Azure, SQS FIFO with MessageGroupId on AWS, where a dead-letter queue gives up the order for the parcel whose command it takes. Self-hosted, RabbitMQ comes closest with a single active consumer per quorum queue (delayed messages since 4.4): order then holds per queue rather than per parcel, so one stuck command holds up every parcel in its queue.',
    runnerUp:
      'A Kafka topic keyed by parcel id, if Kafka is already there. It loses because retries, delays and dead-lettering become application code, and a stuck command blocks every parcel in its partition. A share group fixes the blocking but drops the order.',
    ruledOut: 'SNS or EventBridge: fan-out turns a command into several executions. Core NATS: at-most-once.',
  },
  {
    id: 'parcel-history',
    title: 'Parcel history as the system of record',
    needs:
      'A stream per parcel, kept forever, read from the start in one call, appended to only at the expected revision so two couriers cannot record conflicting deliveries.',
    pick: 'KurrentDB: one stream per parcel, appends with an expected revision, catch-up subscriptions feeding projections. Publish a stable ParcelDelivered to the parcel-events log for other teams instead of exposing the internal events.',
    runnerUp:
      'An event store in the service’s own Postgres, or JetStream with one subject per parcel and Nats-Expected-Last-Subject-Sequence. They lose on projection and subscription tooling, and win if adding a database is the bigger cost. Check KurrentDB’s licence terms from 26.2 on before planning a cluster.',
    ruledOut: 'Kafka: no append conditional on a key’s version and no cheap read of one parcel’s events.',
  },
] as const

export function Choosing() {
  return (
    <>
      <p>
        The table compresses the <Link to="brokers">fact sheets</Link> into one line per broker. The filter dims the
        brokers that lack any requirement you tick; it narrows a shortlist rather than choosing for you. The parcel
        decisions below show the reasoning the filter cannot do.
      </p>
      <ComparisonTable />

      <h3 id="decisions">Three decisions for the parcel system</h3>
      <p>
        The parcel company needs different brokers for different parts, because the parts want different answers to the
        transport questions.
      </p>
      {DECISIONS.map((d) => (
        <article key={d.id} id={d.id} className="decision" aria-labelledby={`decision-${d.id}`}>
          <h4 id={`decision-${d.id}`}>{d.title}</h4>
          <dl>
            <div>
              <dt>Needs</dt>
              <dd>{d.needs}</dd>
            </div>
            <div>
              <dt>Pick</dt>
              <dd>{d.pick}</dd>
            </div>
            <div>
              <dt>Runner-up</dt>
              <dd>{d.runnerUp}</dd>
            </div>
            <div>
              <dt>Ruled out</dt>
              <dd>{d.ruledOut}</dd>
            </div>
          </dl>
        </article>
      ))}
      <p>
        Cloud and team decide between the candidates that fit. On one cloud, the managed service with the right model
        usually beats a better product you must run. No throughput numbers appear here: cross-broker benchmarks are
        written by vendors and change with every version. The scaling unit (partition, shard, queue, stream key)
        predicts where the limit sits, and the vendor’s quota pages give its size.
      </p>
    </>
  )
}
