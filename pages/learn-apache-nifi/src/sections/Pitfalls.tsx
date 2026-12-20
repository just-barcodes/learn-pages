import { Section } from '../ui/Section'

const PITFALLS: [string, string][] = [
  [
    'Treating NiFi as a scheduler like Airflow.',
    'NiFi runs continuously and carries the data. CRON scheduling exists per processor, but there are no runs, task dependencies or backfills.',
  ],
  [
    'Treating NiFi’s queues as Kafka topics.',
    'A queue feeds one processor and forgets a FlowFile once it moves on. There are no offsets and no independent readers; only provenance replay sends data again, while its content is archived.',
  ],
  [
    'Expecting provenance to be a catalog, cross-system lineage or a validated audit trail.',
    'It records what one NiFi did to each FlowFile, for as long as retention allows. Schemas, meaning and other systems are outside it.',
  ],
  [
    'Believing back pressure drops data or signals upstream systems to slow down.',
    'It stops scheduling the processor before the full queue. The data waits, in the end at the source, as long as the source keeps it. Inside NiFi, only expiration, auto-termination or a manual drop removes data.',
  ],
  [
    'Setting FlowFile Expiration on regulated data.',
    'Expiration deletes FlowFiles past an age, with an EXPIRE event. On GxP data that is data loss.',
  ],
  [
    'Leaving provenance at its defaults and expecting to replay last week’s file.',
    'Events are kept 24 hours or 1 GB, archived content up to 7 days. Replay needs both.',
  ],
  [
    'Assuming exactly-once delivery.',
    'NiFi delivers at least once. Exactly once holds only from Kafka to Kafka with transactions. Make receivers idempotent.',
  ],
  [
    'Assuming a cluster replicates data.',
    'Nodes share the flow, not the data. What is queued on a node lives on its disks only.',
  ],
  [
    'Running ListSFTP or ListFile on a shared folder on all nodes.',
    'Each node lists every file and the data arrives several times. Run the listing on the primary node and load-balance the connection after it.',
  ],
  [
    'Copying the flow for each site.',
    'Version one process group and give each site its own parameter context and mapping spec.',
  ],
  ['Putting Python processors into production.', 'In 2.13 they are beta and disabled by default.'],
  [
    'Starting a new install on NiFi Registry.',
    'It is deprecated and planned for removal in 3.0. Use a Git registry client.',
  ],
]

export function Pitfalls() {
  return (
    <Section id="pitfalls">
      <dl className="pitfalls">
        {PITFALLS.map(([wrong, right]) => (
          <div key={wrong}>
            <dt>
              <span className="pitfall-mark" aria-hidden="true">
                ✗{' '}
              </span>
              <span className="visually-hidden">Mistake: </span>
              {wrong}
            </dt>
            <dd>{right}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}
