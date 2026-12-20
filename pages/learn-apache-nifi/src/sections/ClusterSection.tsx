import { ClusterSim } from '../sim/ClusterSim'
import { Section } from '../ui/Section'

export function ClusterSection() {
  return (
    <Section id="cluster">
      <p>
        The central NiFi is a cluster of three nodes. NiFi calls its design zero-leader clustering: every node runs the
        same flow on its own share of the data, and any node’s UI edits the flow for all of them. Two roles are elected.
        The <strong>cluster coordinator</strong> tracks membership: nodes send it a heartbeat every 5 seconds, and a
        node silent for 40 seconds is disconnected. The <strong>primary node</strong> runs the processors set to run on
        the primary node only. The election uses ZooKeeper, or Kubernetes Leases when{' '}
        <code>nifi.cluster.leader.election.implementation</code> is <code>KubernetesLeaderElectionManager</code>.
      </p>
      <p>
        Nodes share the flow, not the data. Each node has its own three repositories on its own disks, and a FlowFile
        queued on node-2 exists only there. Nothing is replicated: if node-2’s disk is lost, so is what was queued on
        it, unless the source can deliver it again.
      </p>
      <p>
        Sites and contract labs also drop files into a shared SFTP folder at the centre, the drop zone. If every node
        ran ListSFTP on that folder, each would list and fetch every file. The raw object would be written three times
        to the same key, which is harmless, but the table would get every row three times, and the MERGE would have to
        remove two duplicates of each. So ListSFTP runs on the primary node only, keeps what it has listed in cluster
        state (stored in ZooKeeper or a Kubernetes ConfigMap, so a new primary continues where the old one stopped), and
        the connection after it spreads the work with a load balance strategy:
      </p>
      <dl className="defs">
        <div>
          <dt>Do not load balance (default)</dt>
          <dd>Every FlowFile stays on the node that created it: here, the primary node does all the fetching.</dd>
        </div>
        <div>
          <dt>Round robin</dt>
          <dd>
            FlowFiles go to the nodes in turn. A node that cannot be reached is skipped: FlowFiles on the other nodes
            that waited to be sent to it go to another node instead. FlowFiles already on its own disk stay there.
          </dd>
        </div>
        <div>
          <dt>Partition by attribute</dt>
          <dd>
            FlowFiles with the same value of an attribute (<code>site.id</code> here) go to the same node, by consistent
            hashing. If that node is down they do not fail over; they wait for it.
          </dd>
        </div>
        <div>
          <dt>Single node</dt>
          <dd>All FlowFiles go to one node that NiFi picks. If it is down, they wait.</dd>
        </div>
      </dl>
      <p>
        A disconnected node can be <strong>offloaded</strong>: NiFi stops its processors and rebalances its FlowFiles to
        the connected nodes. That needs the node to be reachable. A node without power cannot receive the request, so
        its FlowFiles stay on its disk until it comes back.
      </p>
      <p>
        If that disk were lost: a FlowFile still queued for FetchSFTP points to a file that is still in the drop zone,
        whatever the Completion Strategy, but ListSFTP’s state records it as listed, so fetching it is a manual step. A
        file FetchSFTP had already fetched, but node-2 had not yet sent on, is still in the drop zone with Completion
        Strategy None (the default), or in the move directory with Move File; either way ListSFTP has it as listed, so
        fetching it again is a manual step. With Delete File, the copy on node-2’s disk was the only one, and the file
        is lost.
      </p>
      <p className="predict">
        <strong>Predict first.</strong> Power off node-2 while it holds its share of the files, then let 12 more files
        arrive. Which files reach the lakehouse, and does the answer change with round robin?
      </p>
      <ClusterSim />
    </Section>
  )
}
