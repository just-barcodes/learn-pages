import { LinkDown } from '../sim/LinkDown'
import { Section } from '../ui/Section'

export function LinkDownSection() {
  return (
    <Section id="link-down">
      <p>
        Between two processors sits a connection: a queue with two back pressure thresholds, an object count (10,000
        FlowFiles by default) and a data size (1 GB). When a queue reaches either one, NiFi stops scheduling the
        processor that feeds it. Nothing is dropped, and no signal goes upstream over the network: the processor is
        simply not triggered, so its own input queue fills next. The pressure moves back one hop at a time. A source
        processor stops the same way, when its own output queue is full: ListFile stops once <code>listed</code> holds
        10,000 FlowFiles, and new files then wait in the export folder. A listed FlowFile has attributes that point to a
        file and no content (0 bytes), so <code>listed</code> can reach the object threshold but never the size
        threshold.
      </p>
      <p>
        Waiting at the source works only while the source keeps the file. If the LIMS or the historian cleans its export
        folder after a few days, an outage longer than that loses files. A file that was not yet listed leaves no NiFi
        event. One that was listed but removed before the fetch has a CREATE and no FETCH: FetchFile routes it to{' '}
        <code>not.found</code>, and a DROP follows if that relationship is auto-terminated. Once FetchFile has read a
        file, its Completion Strategy decides what happens to the source copy: None (the default) leaves it, Move File
        moves it to another directory, Delete File deletes it, in each case only after FetchFile’s session has
        committed.
      </p>
      <p>
        Back pressure decides whether a processor is scheduled; it does not interrupt a run. So one run can push a queue
        past a threshold: a single 2 GB file passes a 1 GB threshold, and one ListFile run adds its whole listing. NiFi
        colours a connection’s bars green up to 60%, yellow to 85% and red above, and marks a full connection red.
      </p>
      <p>Two more settings on a connection change what leaves it.</p>
      <ul>
        <li>
          A <strong>prioritizer</strong> decides which FlowFile goes first: FirstInFirstOut, NewestFlowFileFirst,
          OldestFlowFileFirst, or PriorityAttribute (by an attribute named <code>priority</code>). With none selected
          the order is not specified. Here it sends quality results before historian backfill when the link returns.
        </li>
        <li>
          <strong>FlowFile Expiration</strong> removes FlowFiles that have been in NiFi longer than a set age, counted
          from when they entered NiFi, and records an EXPIRE event for each. It is off by default (<code>0 sec</code>)
          and it is the only setting here that deletes data. Flows that carry GxP data (data under the good-practice
          regulations for medicines) leave it off.
        </li>
      </ul>
      <p>
        A failed send needs a plan too. PublishKafka’s <code>failure</code> relationship can be set to retry
        automatically, with a back-off between attempts: <em>penalize</em> holds back only the FlowFile that failed,
        while <em>yield</em> stops scheduling the whole processor for a while, which suits a link that is down for every
        FlowFile. The wait doubles after each failure, up to a maximum. When the retries are used up, the FlowFile goes
        to the connections of <code>failure</code>, or is dropped if <code>failure</code> is auto-terminated.
      </p>
      <p>
        PublishKafka sends FlowFile content as Kafka messages, and a message has a size limit: about 1 MB by default on
        the producer and the broker. With a Record Reader and Record Writer set, PublishKafka sends each mapped record
        as one message, well under it. The raw copy of a file goes as one message, and a 2 GB historian export does not
        fit: the limit can be raised, but a message sits whole in producer and broker memory, so a few megabytes is the
        practical ceiling.
      </p>
      <p>
        So on the raw branch a RouteOnAttribute opens a large-file path: it sends any file whose <code>file.size</code>{' '}
        is over the message limit to a PutS3Object, which writes it straight to object storage under the same fixed key
        the central cluster uses for small files (<code>raw/site-14/</code> plus the file name) and with{' '}
        <code>content_SHA-256</code> as object metadata. While the link is down, the queue before PutS3Object holds the
        file on the site’s disk. Give each site object storage credentials that can write only under its own prefix, so
        on this path a wrong <code>site.id</code> fails instead of overwriting another site’s files. A ReplaceText then
        swaps the content for a short reference message (key, size, hash), which a PublishKafka sends to the reference
        topic with the same headers. The central cluster reads that topic only to record that the file arrived; its raw
        branch does not read it, so nothing overwrites the object.
      </p>
      <p>
        The model below is site 14’s collector cut to five of its processors: ListFile, FetchFile,
        CryptographicHashContent, JoltTransformRecord and the PublishKafka that sends the mapped records. It leaves out
        the UpdateAttribute that sets site.id and the ExtractText that reads batch.id and clones each FlowFile to the
        raw branch with its large-file path. Its PublishKafka retries <code>failure</code> with yield, and the model
        ignores the retry limit, so a failed send keeps the FlowFile in <code>mapped</code> however often it fails. Each
        30-minute step lists the files that landed, moves each FlowFile one hop, and sends what the link allows. After
        every action the panel beside the model says what changed and why.
      </p>
      <p className="predict">
        <strong>Predict first.</strong> The link stays down for six hours. Which processor stops first, which one keeps
        running the longest, and where are the newest LIMS files at the end? Then load “Link down six hours”.
      </p>
      <LinkDown />
    </Section>
  )
}
