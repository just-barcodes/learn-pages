import { Lineage } from '../sim/Lineage'
import { Section } from '../ui/Section'
import { TableFrame } from '../ui/TableFrame'

export function Provenance() {
  return (
    <Section id="provenance">
      <p>
        An auditor asks for evidence that LIMS result 4711 for batch B2412-07 from site 14 reached the lakehouse
        unchanged. Two terms set the bar. <dfn>GxP</dfn> is the family of good-practice regulations for medicines
        (manufacturing, laboratory, distribution and others). <dfn>ALCOA+</dfn> is what regulators expect of GxP data:
        attributable, legible, contemporaneous, original or a true copy, and accurate, plus complete, consistent,
        enduring and available. The UK regulator, the MHRA (Medicines and Healthcare products Regulatory Agency), says
        in its data integrity guidance that data transfer “should be validated” and “there should be an audit trail for
        this process”. NiFi’s part of that evidence is provenance.
      </p>
      <h3>What provenance records</h3>
      <p>
        For each thing NiFi does to a FlowFile it writes a <span className="c-prov">provenance event</span>: the time,
        the event type, the component, the FlowFile’s uuid, a snapshot of its attributes and a pointer to its content.
        Events link FlowFiles to each other: <strong>CLONE</strong> (an exact copy with a new uuid),{' '}
        <strong>FORK</strong> (new FlowFiles derived from one, as JoltTransformRecord does) and <strong>JOIN</strong>{' '}
        (one FlowFile made from many, as MergeRecord does). From these links NiFi draws a FlowFile’s lineage, up to its
        parents and down to its children.
      </p>
      <h3>Answering the auditor</h3>
      <ol className="steps">
        <li>
          Start at the lakehouse. The common model keeps <code>site.id</code>, <code>batch.id</code>, the source file
          name and <code>content_SHA-256</code> on every row, so the row for result 4711 gives site 14, batch B2412-07,
          the hash and the file: QC_RESULTS_B2412-07.csv.
        </li>
        <li>
          Search site 14’s provenance for the file. Only the event type, FlowFile uuid, filename, component id and
          relationship are searchable by default (<code>nifi.provenance.repository.indexed.fields</code>). To search by{' '}
          <code>batch.id</code>, list it in <code>nifi.provenance.repository.indexed.attributes</code> before the data
          arrives.
        </li>
        <li>
          Read the lineage: CREATE when ListFile saw the file, FETCH when the bytes were read, ATTRIBUTES_MODIFIED when{' '}
          <code>content_SHA-256</code> was written (the hash of the bytes as received), CLONE into a raw and a mapping
          branch, then SEND to Kafka on each branch, after a FORK and CONTENT_MODIFIED on the mapping branch.
        </li>
        <li>
          Search the central cluster’s provenance for RECEIVE events with the same filename. They have new uuids,
          because each NiFi keeps its own provenance; the Kafka headers carried <code>filename</code>,{' '}
          <code>site.id</code>, <code>batch.id</code> and <code>content_SHA-256</code> across. The filename is indexed
          by default, and <code>site.id</code> in each event’s attributes tells apart two sites that used the same name.
          Follow the central FlowFile with the raw bytes to the SEND that wrote{' '}
          <code>raw/site-14/QC_RESULTS_B2412-07.csv</code>. For a file too large for Kafka, the centre has a RECEIVE
          only for the reference message; find the site’s SEND to object storage instead (see{' '}
          <a href="#link-down">When the link to the centre is down</a>).
        </li>
        <li>
          Hash that object in the lakehouse with SHA-256 and compare it with <code>content_SHA-256</code> from the
          site’s events, or with the copy stored with the object and the row once the events have aged off.
        </li>
        <li>
          For the mapped value of result 4711, run site 14’s Jolt spec as it was on that day (its history is in Git) on
          the raw file again, and compare the output with the table row.
        </li>
      </ol>
      <TableFrame label="What each outcome means">
        <table className="ref-table">
          <thead>
            <tr>
              <th scope="col">You find</th>
              <th scope="col">It means</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Hashes match</th>
              <td>The raw bytes in the lakehouse are the bytes FetchFile read at the site.</td>
            </tr>
            <tr>
              <th scope="row">No SEND at the site</th>
              <td>The file never left site 14. Look for it in the queues, and for a DROP or EXPIRE event.</td>
            </tr>
            <tr>
              <th scope="row">A SEND at the site, no RECEIVE of the raw bytes at the centre</th>
              <td>
                It is between the two NiFis (still in Kafka, or lost there), or the central events already aged off. For
                a file too large for Kafka this is normal (see step 4).
              </td>
            </tr>
            <tr>
              <th scope="row">Hashes differ</th>
              <td>
                The bytes changed after the site hashed them. First look for a CONTENT_MODIFIED event on the raw branch
                in either NiFi before the bytes left it. For a large file, the ReplaceText that writes the reference
                message runs after the SEND to object storage, so it cannot explain the change. If there is none, the
                change is outside what provenance records: check whether a later file with the same name overwrote the
                fixed key, then look in Kafka, in object storage, and at who can write to the bucket or to the nodes’
                disks.
              </td>
            </tr>
            <tr>
              <th scope="row">No events at all</th>
              <td>Retention passed. With the defaults, events older than 24 hours, or beyond 1 GB, are gone.</td>
            </tr>
          </tbody>
        </table>
      </TableFrame>
      <h3>What provenance does not record</h3>
      <p>
        Provenance does not know what the LIMS did before the export, whether a result is correct, what the fields mean
        or which schema they follow, or what happens after the last SEND: who reads or changes the lakehouse table. It
        is per NiFi instance, not lineage across systems. It is evidence about NiFi’s handling, not a validated audit
        trail by itself; whether the flow and its records meet GxP is a validation question for the company.
      </p>
      <p>
        Retention decides how long the evidence exists. Provenance keeps 24 hours or 1 GB by default, the content
        archive up to 7 days or 50% of the disk. Replay needs the event, the archived bytes and the connection the
        replay goes into, so it ends when the archive ages off, even if the event is still there. For retention measured
        in years, raise the limits and export the events to a long-term store with a reporting task (a background task
        NiFi runs outside the flow) such as SiteToSiteProvenanceReportingTask.
      </p>
      <p>
        Keep <code>content_SHA-256</code> outside provenance too, as object metadata on the raw object and as a column
        of the table row, so that the hash check in step 5 still works after the events are gone. A hash kept next to
        the data catches corruption, not a deliberate change: whoever can rewrite the object can rewrite its metadata.
        To catch deliberate changes, keep the hashes or the exported events where the writers of the data cannot change
        them, such as a bucket with object lock in compliance mode (S3 Object Lock on AWS).
      </p>
      <p>
        Below are the events of the file followed in <a href="#flowfile">the FlowFile section</a>, as two lineage
        graphs. Select an event to see its snapshot and whether it can be replayed, then age the file.
      </p>
      <p className="predict">
        <strong>Predict first.</strong> With the default settings, what can the auditor still see two days after the
        file arrived? With provenance raised to 30 days, can the raw send still be replayed after ten days?
      </p>
      <Lineage />
    </Section>
  )
}
