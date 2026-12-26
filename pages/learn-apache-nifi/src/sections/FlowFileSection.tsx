import { FollowResult } from '../sim/FollowResult'
import { Section } from '../ui/Section'
import { TableFrame } from '../ui/TableFrame'

export function FlowFileSection() {
  return (
    <Section id="flowfile">
      <p>
        Follow one file. Site 14’s LIMS writes <code>QC_RESULTS_B2412-07.csv</code>, 48 KB of test results for batch
        B2412-07, into <code>/data/lims/export</code>.
      </p>
      <h3>FlowFile</h3>
      <p>
        A FlowFile is not a file. It is NiFi’s record of one piece of data: a map of string{' '}
        <span className="c-attr">attributes</span> (<code>filename</code>, <code>uuid</code>, anything a processor adds)
        and a pointer to its <span className="c-content">content</span>, a range of bytes in the content repository
        (NiFi calls the stored bytes a content claim). Attributes are kept in memory and cheap to read. Content stays on
        disk and is read only by the processors that need the bytes. That is why flows copy the few values they route or
        search on, such as <code>batch.id</code>, into attributes early.
      </p>
      <h3>Processors, relationships and sessions</h3>
      <p>
        A processor takes FlowFiles from its input queue, does one thing, and transfers each FlowFile to a named
        relationship: <code>success</code>, <code>failure</code>, <code>original</code> and so on. It does this inside a{' '}
        <strong>session</strong>. All changes of one run (new FlowFiles, attributes, content, transfers) are committed
        together or rolled back together, and a rollback puts the FlowFiles back in the input queue as if the run never
        happened.
      </p>
      <p>
        Every relationship goes to a connection or is auto-terminated, which removes the FlowFile from the flow. Errors
        are routed the same way. A <code>failure</code> relationship set to Automatically Retry puts the FlowFile back
        in the input queue for a number of attempts, with a back-off that penalizes the FlowFile or yields the
        processor; after the last attempt it goes to the <code>failure</code> connection, for example to a processor
        that writes bad files to a folder. Processors run on a timer (by default whenever there is work) or on a CRON
        expression. There is no job and no run: the flow is always on.
      </p>
      <h3>Pass by reference, copy on write</h3>
      <p>
        Routing a FlowFile moves its attributes and pointer; connecting one relationship to two connections clones them.
        Neither copies the bytes. Content is immutable: a processor that changes it writes new bytes to a new place and
        moves the pointer. The old bytes stay while a FlowFile points to them, and after that in the content archive,
        where provenance can still reach them.
      </p>
      <h3>The three repositories</h3>
      <TableFrame label="The three repositories">
        <table className="ref-table">
          <thead>
            <tr>
              <th scope="col">Repository</th>
              <th scope="col">Holds</th>
              <th scope="col">After a crash or kill -9</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">FlowFile repository</th>
              <td>
                Every FlowFile in the flow: its attributes, its content pointer and the queue it is in. Each commit is
                appended to a write-ahead log; every 20 seconds by default a checkpoint compacts the log into a
                snapshot.
              </td>
              <td>
                NiFi replays the log and puts each FlowFile back in the queue its last committed session left it in. A
                kill loses nothing committed. A power loss or OS crash can lose the last commits, because NiFi does not
                force each write to disk (<code>nifi.flowfile.repository.always.sync</code> is false by default).
              </td>
            </tr>
            <tr>
              <th scope="row">Content repository</th>
              <td>
                The bytes, packed into large files shared by many FlowFiles, never changed in place. Bytes no FlowFile
                points to move to an archive: on by default, kept up to 7 days or until the disk is 50% full.
              </td>
              <td>Committed content is intact. Bytes written by a session that did not commit are cleaned up.</td>
            </tr>
            <tr>
              <th scope="row">Provenance repository</th>
              <td>
                One event for each thing that happened to each FlowFile (CREATE, FETCH, SEND, DROP …), with the
                attributes at that moment and the content pointer. Kept 24 hours or 1 GB by default.
              </td>
              <td>Events are on disk and survive. They age off by time and size, not by restart.</td>
            </tr>
          </tbody>
        </table>
      </TableFrame>
      <p>
        So a kill -9 loses nothing that was committed: queues come back from the FlowFile repository, bytes from the
        content repository. Work that was not committed rolls back and runs again, which is where duplicates come from
        (see <a href="#delivery">delivery</a>).
      </p>
      <p className="predict">
        <strong>Predict first.</strong> Which of the steps below write new bytes to the content repository, and which
        only change attributes?
      </p>
      <FollowResult />
    </Section>
  )
}
