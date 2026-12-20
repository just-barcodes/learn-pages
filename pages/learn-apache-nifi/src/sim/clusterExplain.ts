// Plain sentences for the panel of "Where the FlowFiles are", one set per action.
import {
  diskCount,
  duplicateCount,
  FILES_PER_DELIVERY,
  NODES,
  PER_ROUND,
  redistributedNextRound,
  singleNodeTarget,
  STRATEGY_LABEL,
  strandedCount,
  type Cluster,
  type Execution,
  type LoadBalanceStrategy,
  type NodeId,
} from './cluster'
import { agree, plural } from './format'

export type ClusterAction =
  | { kind: 'start' }
  | { kind: 'deliver' }
  | { kind: 'process' }
  | { kind: 'power-off'; node: NodeId }
  | { kind: 'power-on'; node: NodeId }
  | { kind: 'offload'; node: NodeId; moved: number }
  | { kind: 'offload-refused'; reason: string }
  | { kind: 'strategy'; strategy: LoadBalanceStrategy }
  | { kind: 'execution'; execution: Execution }

function placement(c: Cluster): string {
  const parts = NODES.map((n) => {
    const node = c.nodes[n]
    const waits = Object.entries(node.waiting)
      .filter(([, f]) => f.length > 0)
      .map(([t, f]) => `${f.length} waiting for ${t}`)
    const status = node.status === 'connected' ? '' : node.status === 'powered-off' ? ' (powered off)' : ' (offloaded)'
    return `${n}${status} holds ${node.queue.length}${waits.length ? ` plus ${waits.join(', ')}` : ''}`
  })
  return `${parts.join('; ')}.`
}

const waitingTotal = (c: Cluster) => NODES.reduce((n, id) => n + diskCount(c.nodes[id]) - c.nodes[id].queue.length, 0)

function explainDelivery(before: Cluster, after: Cluster): string[] {
  const listings = after.flowFileSeq - before.flowFileSeq
  const files = `${FILES_PER_DELIVERY} files`
  const listedFiles = after.listedFileNames.length - before.listedFileNames.length
  const listedText = plural(listedFiles, 'file')
  // Files that waited while no node could list them are listed together with the new ones.
  const backlog = listedFiles > FILES_PER_DELIVERY ? `, together with the earlier files no node had listed` : ''
  const out: string[] = []
  if (listings === 0) {
    return [`${files} landed in the drop zone, but no node could pick them up.`, placement(after)]
  } else if (after.execution === 'primary') {
    out.push(
      `${files} landed in the drop zone. ListSFTP runs on the primary node only, so ${after.primary} listed them${backlog} and created one FlowFile per file: ${listedText}.`,
    )
  } else {
    out.push(
      `${files} landed in the drop zone. ListSFTP runs on all nodes, so every connected node listed them${backlog} and created a FlowFile for each: ${plural(listings, 'FlowFile')} for ${listedText}.`,
    )
  }
  const waiting = waitingTotal(after) - waitingTotal(before)
  switch (after.strategy) {
    case 'none':
      out.push('The connection does not load balance, so every FlowFile stays on the node that created it.')
      break
    case 'round-robin':
      out.push('Round robin spread them over the connected nodes and skipped any node it cannot reach.')
      break
    case 'partition':
      out.push(
        waiting > 0
          ? `Partition by site.id sends each site to its node. ${plural(waiting, 'FlowFile')} ${agree(waiting, 'belongs', 'belong')} to a node that is down, so ${agree(waiting, 'it waits', 'they wait')} on the sending node’s disk: partitioning does not fail over.`
          : 'Partition by site.id sent each site’s files to the same node.',
      )
      break
    case 'single':
      out.push(
        waiting > 0
          ? `Single node sends everything to ${singleNodeTarget(after)}, which is down, so ${plural(waiting, 'FlowFile')} ${agree(waiting, 'waits', 'wait')} on the sending node.`
          : `Single node sent everything to one node (${singleNodeTarget(after)} here).`,
      )
      break
  }
  out.push(placement(after))
  return out
}

function explainProcessRound(before: Cluster, after: Cluster): string[] {
  const wrote = after.written.length - before.written.length
  const out = [
    `Each connected node ran FetchSFTP and wrote up to ${PER_ROUND} files: ${plural(wrote, 'file')} reached the lakehouse this round.`,
  ]
  const redistributed = redistributedNextRound(before) > 0
  if (redistributed)
    out.push(
      'Round robin sent what was waiting for an unreachable node to the connected nodes instead. FlowFiles on a powered-off node’s own disk cannot move.',
    )
  const dups = duplicateCount(after) - duplicateCount(before)
  if (dups > 0)
    out.push(
      `${plural(dups, 'write')} repeated a file another node had already written: ${agree(dups, 'a duplicate', 'duplicates')} from listing on all nodes.`,
    )
  const s = strandedCount(after)
  if (s > 0) out.push(`${plural(s, 'FlowFile')} on a powered-off node did not move: no other node can read that disk.`)
  out.push(placement(after))
  return out
}

/** The sentences for one action, given the cluster before and after it. */
// The switch covers every action kind, which TypeScript checks; oxlint cannot see that.
// oxlint-disable-next-line typescript/consistent-return
export function explainCluster(action: ClusterAction, before: Cluster, after: Cluster): string[] {
  switch (action.kind) {
    case 'start':
      return [
        `${FILES_PER_DELIVERY} files from the sites became one FlowFile each through ListSFTP on ${after.primary}, the primary node, and were partitioned by site.id. Nothing has been written yet.`,
        placement(after),
      ]
    case 'deliver':
      return explainDelivery(before, after)
    case 'process':
      return explainProcessRound(before, after)
    case 'power-off': {
      const n = diskCount(after.nodes[action.node])
      const out = [
        n === 0
          ? `${action.node} lost power. It had no FlowFiles on its disk, so nothing is stranded.`
          : `${action.node} lost power. Its ${plural(n, 'FlowFile')} ${agree(n, 'stays', 'stay')} on its own disk: the other nodes have no copy, and nothing is lost unless that disk is.`,
      ]
      if (before.primary === action.node && after.primary !== action.node) {
        out.push(
          `${after.primary} was elected primary node. ListSFTP keeps its listing state in the cluster, so the new primary continues without listing the old files again.`,
        )
      }
      out.push(placement(after))
      return out
    }
    case 'power-on':
      return [
        before.nodes[action.node].status === 'offloaded'
          ? `${action.node} reconnected and is a member of the cluster again. Offload emptied its disk, so it starts with nothing queued; it gets new FlowFiles only when the load balance strategy sends it some.`
          : `${action.node} is back and rejoined the cluster. It processes what is on its disk, and nodes holding FlowFiles for it send them at the next round.`,
        placement(after),
      ]
    case 'offload':
      return [
        `${action.node} was disconnected and offloaded: its ${plural(action.moved, 'FlowFile')} moved to the connected nodes, together with anything other nodes held for it, and it left the cluster.${after.strategy === 'partition' ? ' Partition by attribute now maps its sites to the remaining nodes.' : ''}`,
        placement(after),
      ]
    case 'offload-refused':
      return [action.reason]
    case 'strategy':
      return [
        `Load balance strategy is now ${STRATEGY_LABEL[action.strategy]}. It applies to the next FlowFiles; queued ones stay where they are.${action.strategy === 'round-robin' ? ' What waits for an unreachable node goes to the connected nodes at the next round.' : ''}`,
      ]
    case 'execution':
      return [
        action.execution === 'primary'
          ? 'ListSFTP now runs on the primary node only: one listing for the cluster.'
          : 'ListSFTP now runs on all nodes: each node lists the same drop zone at the next delivery.',
      ]
  }
}
