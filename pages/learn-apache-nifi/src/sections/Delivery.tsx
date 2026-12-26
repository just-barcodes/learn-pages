import { Section } from '../ui/Section'

function Timeline({ title, steps }: { title: string; steps: { label: string; ack?: boolean; crash: string }[] }) {
  return (
    <div className="tl">
      <h4>{title}</h4>
      <ol className="tl-steps">
        {steps.map((s) => (
          <li key={s.label} className={s.ack ? 'is-ack' : undefined}>
            <span className="tl-label">
              {s.ack && <span className="mark">offset committed</span>} {s.label}
            </span>
            <span className="tl-crash">Crash here: {s.crash}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function Delivery() {
  return (
    <Section id="delivery">
      <p>
        NiFi takes ownership of data in two steps: it commits the session to its repositories, then acknowledges the
        source (deletes or moves the file, commits the Kafka offset, answers the HTTP request). The Developer Guide asks
        processors to work in that order and says why: a crash between the two steps makes the source deliver again, and
        “potential data duplication is preferred over potential data loss”. The far end follows the same rule from the
        other side. PublishKafka waits for Kafka’s acknowledgement, then commits; a crash in between sends the FlowFile
        again after the restart. A flaky link does the same without a crash: when the acknowledgement times out after
        Kafka has written the message, PublishKafka routes the FlowFile to failure, and the retry writes it a second
        time.
      </p>
      <p>
        So NiFi delivers at least once. Exactly once exists from Kafka to Kafka only: with Commit Offsets set to false
        on ConsumeKafka and transactions enabled on PublishKafka, the consumed offsets are committed in the same Kafka
        transaction as the output. Everywhere else, make the receiver idempotent. In this example the raw copy goes to
        object storage under a fixed key built from the site and the file name, so a second write replaces the object
        with the same bytes; this relies on each site never writing two different files under one name, so a corrected
        re-export needs a new name. PutIcebergRecord only appends, so the table can hold a result twice; the lakehouse
        removes duplicates with a MERGE keyed on <code>site.id</code>, <code>batch.id</code> and the LIMS result id, a
        field of each mapped record.
      </p>
      <p>
        Once a session has committed and the source is acknowledged, the source will not deliver again. From then on
        NiFi owns the data, and the node’s disks are part of your durability story: lose a disk and you lose what was
        queued on it.
      </p>
      <h3>The stateless engine</h3>
      <p>
        A process group can run on the stateless engine instead. The whole group then acts like one processor: one
        thread takes one input and runs it through every processor to the end, and the source is acknowledged only after
        the last one succeeds. Queues inside the group stay in memory (not persisted, and not swapped to disk when they
        grow), and back pressure and prioritizers are ignored. If a FlowFile reaches a Failure Port, or the group takes
        longer than its timeout (1 minute by default), the whole transaction rolls back and the source delivers again. A
        merge processor such as MergeRecord makes the engine run the source processor (here ConsumeKafka) again in the
        same transaction, until the bin is full, reaches its Max Bin Age, or the group times out and rolls back; so set
        a Max Bin Age shorter than the timeout.
      </p>
      <figure className="figure" aria-labelledby="tl-cap">
        <div className="tl-pair">
          <Timeline
            title="Traditional engine: each processor commits"
            steps={[
              {
                label: 'ConsumeKafka reads the record and commits its session',
                ack: true,
                crash: 'the record is safe on NiFi’s disk; Kafka will not send it again',
              },
              {
                label: 'MergeRecord batches it with other records and commits',
                crash: 'restored from the repositories, batched or not, and processing continues',
              },
              {
                label: 'PutIcebergRecord writes to the lakehouse and commits',
                crash: 'written but not committed: NiFi writes it again (a duplicate)',
              },
            ]}
          />
          <Timeline
            title="Stateless engine: the group is one transaction"
            steps={[
              { label: 'ConsumeKafka reads the record (offset not yet committed)', crash: 'Kafka sends it again' },
              {
                label: 'MergeRecord batches it with more records, read in the same transaction',
                crash: 'Kafka sends them all again',
              },
              {
                label: 'PutIcebergRecord writes the batch, then the offsets are committed',
                ack: true,
                crash: 'before the commit, Kafka sends them all again (a duplicate write)',
              },
            ]}
          />
        </div>
        <figcaption id="tl-cap">
          One Kafka record through the group that loads the table. Where the offset is committed decides who holds the
          data during a crash: NiFi’s disks (traditional) or Kafka (stateless).
        </figcaption>
      </figure>
      <p>
        Choose stateless for a transactional source (Kafka, JMS, SQS) with one destination, when the source should keep
        the data until the end. With several destinations a rollback repeats the sends that had already succeeded. The
        central flow in “Follow QC_RESULTS_B2412-07.csv” has two (object storage and the table), so split off the table
        load: one group that reads only the common-model topic and writes only the table. If that group runs stateless
        and the lakehouse is down, every attempt fails or times out and rolls back, the offsets stay where they were,
        and the records wait in Kafka: consumer lag grows and NiFi’s disks hold nothing. When the lakehouse returns, the
        group continues from the last committed offset.
      </p>
      <p>
        With the stateless engine, Kafka holds them only as long as the topic’s retention: <code>retention.ms</code>, 7
        days by default. Kafka deletes old records by age, not by whether they have been read; its docs call retention
        “an SLA on how soon consumers must read their data”. If the lakehouse stays down past that, the committed offset
        points at deleted records, and ConsumeKafka’s Auto Offset Reset (Kafka’s <code>auto.offset.reset</code>) decides
        where to continue. Its default, <code>latest</code>, skips to the end of the topic, so the deleted records and
        every unread record still in it are lost without an error. With <code>earliest</code> on the table-load group,
        only what retention deleted is lost, and just as silently, so watch consumer lag.
      </p>
      <p>
        Set the retention of every topic the central cluster reads (common-model, raw, the reference topic for large
        files, and the ERP change topics Debezium writes) to longer than the longest lakehouse outage or stop of the
        central flows you plan for: back pressure in any of those flows leaves its records in Kafka.
      </p>
    </Section>
  )
}
