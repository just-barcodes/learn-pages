// Model for "Where the FlowFiles are": a three-node central cluster lists a shared SFTP drop zone and
// load-balances the listing. Each node keeps its FlowFiles on its own disk; nothing is replicated.

export const NODES = ['node-1', 'node-2', 'node-3'] as const
export type NodeId = (typeof NODES)[number]
export type NodeStatus = 'connected' | 'powered-off' | 'offloaded'
export type LoadBalanceStrategy = 'none' | 'round-robin' | 'partition' | 'single'
export type Execution = 'primary' | 'all'

export const STRATEGY_LABEL: Record<LoadBalanceStrategy, string> = {
  none: 'Do not load balance',
  'round-robin': 'Round robin',
  partition: 'Partition by attribute (site.id)',
  single: 'Single node',
}

export interface ClusterFlowFile {
  /** Unique per FlowFile, so duplicate listings of one file stay apart. */
  id: string
  file: string
  site: number
  listedBy: NodeId
}

export interface ClusterNode {
  status: NodeStatus
  /** FlowFiles in this node's queue before FetchSFTP, on this node's disk. */
  queue: ClusterFlowFile[]
  /** FlowFiles on this node's disk that wait to be sent to another node. */
  waiting: Partial<Record<NodeId, ClusterFlowFile[]>>
}

export interface Cluster {
  nodes: Record<NodeId, ClusterNode>
  primary: NodeId
  strategy: LoadBalanceStrategy
  execution: Execution
  /** Files in the drop zone, by name. */
  dropZone: { file: string; site: number }[]
  /** File names ListSFTP has listed: its cluster state, shared by all nodes. */
  listedFileNames: string[]
  written: ClusterFlowFile[]
  /** Where Round robin continues. */
  roundRobinNext: number
  deliveries: number
  /** Last FlowFile number handed out; the difference before and after a delivery is the number of listings. */
  flowFileSeq: number
}

/** The site of each file in one delivery to the drop zone. */
const DELIVERY_SITES = [3, 7, 14, 14, 9, 1, 18, 7, 14, 20, 9, 3]
export const FILES_PER_DELIVERY = DELIVERY_SITES.length
/** Files each connected node fetches and writes per round. */
export const PER_ROUND = 3

const pad = (n: number) => String(n).padStart(2, '0')

/** The short label of a delivered file: its site and its number in the delivery sequence. */
export function chipLabel(f: { file: string; site: number }) {
  const number = /-(\d+)\.csv$/.exec(f.file)?.[1] ?? f.file
  return { site: `site-${pad(f.site)}`, number: `#${number}` }
}

function delivery(n: number) {
  return DELIVERY_SITES.map((site, i) => ({
    file: `site-${pad(site)}/QC_B2412-${pad(n * FILES_PER_DELIVERY + i + 1)}.csv`,
    site,
  }))
}

export function emptyCluster(strategy: LoadBalanceStrategy = 'partition', execution: Execution = 'primary'): Cluster {
  const node = (): ClusterNode => ({ status: 'connected', queue: [], waiting: {} })
  return {
    nodes: { 'node-1': node(), 'node-2': node(), 'node-3': node() },
    primary: 'node-1',
    strategy,
    execution,
    dropZone: [],
    listedFileNames: [],
    written: [],
    roundRobinNext: 0,
    deliveries: 0,
    flowFileSeq: 0,
  }
}

const connected = (c: Cluster) => NODES.filter((n) => c.nodes[n].status === 'connected')
/** Nodes still in the cluster: powered-off nodes stay members, offloaded ones do not. */
const members = (c: Cluster) => NODES.filter((n) => c.nodes[n].status !== 'offloaded')

/** FlowFiles on one node's disk: its queue plus what waits there for other nodes. */
export const diskCount = (node: ClusterNode) => node.queue.length + Object.values(node.waiting).flat().length

/**
 * The node a site's FlowFiles belong to under Partition by attribute. NiFi uses consistent hashing;
 * the model uses a fixed mapping over the member nodes.
 */
export function partitionOf(site: number, c: Cluster): NodeId {
  const m = members(c)
  return m[site % m.length]
}

/** With Single node NiFi picks the node; the model uses the first member of the cluster. */
export const singleNodeTarget = (c: Cluster): NodeId => members(c)[0]

/** Where the connection sends one FlowFile listed on `from`, and where Round robin continues after it. */
// The switch covers every strategy, which TypeScript checks; oxlint cannot see that.
// oxlint-disable-next-line typescript/consistent-return
function targetOf(c: Cluster, from: NodeId, site: number, rr: number): { target: NodeId; rr: number } {
  switch (c.strategy) {
    case 'none':
      return { target: from, rr }
    case 'round-robin': {
      // Round robin skips nodes it cannot reach, so nothing waits.
      const up = connected(c)
      return { target: up[rr % up.length], rr: rr + 1 }
    }
    case 'partition':
      return { target: partitionOf(site, c), rr }
    case 'single':
      return { target: singleNodeTarget(c), rr }
  }
}

/**
 * New files land in the drop zone and ListSFTP runs: on the primary node, or on every connected node.
 * The function works on its own copy of the cluster and returns it.
 */
export function deliverAndList(prev: Cluster): Cluster {
  const c = structuredClone(prev)
  c.dropZone = [...c.dropZone, ...delivery(c.deliveries)]
  c.deliveries += 1
  const listers =
    c.execution === 'primary' ? [c.primary].filter((n) => c.nodes[n].status === 'connected') : connected(c)
  // ListSFTP keeps its listing state in the cluster. On all nodes, every node reads the same state before any
  // of them writes it back, so each lists the same new files.
  const seen = new Set(c.listedFileNames)
  for (const from of listers) {
    for (const f of c.dropZone.filter((d) => !seen.has(d.file))) {
      c.flowFileSeq += 1
      const ff = { id: `ff${c.flowFileSeq}`, file: f.file, site: f.site, listedBy: from }
      const { target, rr } = targetOf(c, from, f.site, c.roundRobinNext)
      c.roundRobinNext = rr
      if (target === from || c.nodes[target].status === 'connected') {
        c.nodes[target].queue.push(ff)
      } else {
        c.nodes[from].waiting[target] = [...(c.nodes[from].waiting[target] ?? []), ff]
      }
    }
  }
  if (listers.length > 0) c.listedFileNames = c.dropZone.map((f) => f.file)
  return c
}

/**
 * Each connected node sends what waits for nodes that are back, then fetches and writes up to PER_ROUND
 * FlowFiles. With Round robin, what waits for an unreachable node goes to the connected nodes instead.
 */
export function processRound(prev: Cluster): Cluster {
  const c = structuredClone(prev)
  const up = connected(c)
  for (const n of up) sendWaiting(c, n, up)
  for (const n of up) {
    const node = c.nodes[n]
    c.written.push(...node.queue.slice(0, PER_ROUND))
    node.queue = node.queue.slice(PER_ROUND)
  }
  return c
}

/** Whether a FlowFile that waits on a connected node for `target` moves this round, and why. */
function waitingMove(c: Cluster, target: NodeId): 'deliver' | 'redistribute' | 'stay' {
  if (c.nodes[target].status === 'connected') return 'deliver'
  return c.strategy === 'round-robin' ? 'redistribute' : 'stay'
}

/** Node `n` sends what waits for nodes that are back; with Round robin, what waits for others goes elsewhere. */
function sendWaiting(c: Cluster, n: NodeId, up: NodeId[]) {
  const node = c.nodes[n]
  for (const [target, ffs] of Object.entries(node.waiting) as [NodeId, ClusterFlowFile[]][]) {
    const move = waitingMove(c, target)
    if (move === 'stay') continue
    const to = (): NodeId => (move === 'deliver' ? target : up[c.roundRobinNext++ % up.length])
    for (const ff of ffs) c.nodes[to()].queue.push(ff)
    delete node.waiting[target]
  }
}

/** How many FlowFiles the next round redistributes because they wait for a node that cannot be reached. */
export function redistributedNextRound(c: Cluster): number {
  return connected(c).reduce(
    (sum, n) =>
      sum +
      (Object.entries(c.nodes[n].waiting) as [NodeId, ClusterFlowFile[]][])
        .filter(([target]) => waitingMove(c, target) === 'redistribute')
        .reduce((k, [, ffs]) => k + ffs.length, 0),
    0,
  )
}

export function powerOff(prev: Cluster, node: NodeId): Cluster {
  // An offloaded node has left the cluster; powering it off changes nothing the cluster sees.
  if (prev.nodes[node].status === 'offloaded') return prev
  const c = structuredClone(prev)
  c.nodes[node].status = 'powered-off'
  if (c.primary === node) c.primary = connected(c)[0] ?? node
  return c
}

/** Powers a node back on, or reconnects an offloaded one. */
export function powerOn(prev: Cluster, node: NodeId): Cluster {
  const c = structuredClone(prev)
  c.nodes[node].status = 'connected'
  if (c.nodes[c.primary].status !== 'connected') c.primary = node
  return c
}

export type OffloadResult = { ok: true; cluster: Cluster; moved: number } | { ok: false; reason: string }

/**
 * Offload: disconnect a node and rebalance its FlowFiles to the connected nodes, together with what other
 * nodes held for it. It needs the node to be reachable; a powered-off node cannot receive the request.
 */
export function offload(prev: Cluster, node: NodeId): OffloadResult {
  if (prev.nodes[node].status === 'powered-off') {
    return {
      ok: false,
      reason: `${node} is powered off, so it cannot receive the offload request. Its FlowFiles stay on its disk until it is back.`,
    }
  }
  if (prev.nodes[node].status === 'offloaded') {
    return { ok: false, reason: `${node} has already left the cluster.` }
  }
  const c = structuredClone(prev)
  const others = connected(c).filter((n) => n !== node)
  if (others.length === 0) return { ok: false, reason: 'No other connected node can take the FlowFiles.' }
  const own = c.nodes[node]
  const moving = [...own.queue, ...Object.values(own.waiting).flat()]
  const heldForIt = others.flatMap((n) => c.nodes[n].waiting[node] ?? [])
  for (const n of others) delete c.nodes[n].waiting[node]
  ;[...moving, ...heldForIt].forEach((ff, i) => c.nodes[others[i % others.length]].queue.push(ff))
  c.nodes[node] = { status: 'offloaded', queue: [], waiting: {} }
  if (c.primary === node) c.primary = others[0]
  return { ok: true, cluster: c, moved: moving.length }
}

export interface NodeView {
  id: NodeId
  status: NodeStatus
  isPrimary: boolean
  queued: ClusterFlowFile[]
  waitingFor: { node: NodeId; flowfiles: ClusterFlowFile[] }[]
}

export function view(c: Cluster): NodeView[] {
  return NODES.map((id) => ({
    id,
    status: c.nodes[id].status,
    isPrimary: c.primary === id,
    queued: c.nodes[id].queue,
    waitingFor: (Object.entries(c.nodes[id].waiting) as [NodeId, ClusterFlowFile[]][])
      .filter(([, f]) => f.length > 0)
      .map(([node, flowfiles]) => ({ node, flowfiles })),
  }))
}

/** How many writes repeated a file already written, because more than one node listed it. */
export function duplicateCount(c: Cluster): number {
  const names = c.written.map((f) => f.file)
  return names.length - new Set(names).size
}

/** How many FlowFiles sit on a powered-off node's disk. */
export function strandedCount(c: Cluster): number {
  return NODES.filter((n) => c.nodes[n].status === 'powered-off').reduce((sum, n) => sum + diskCount(c.nodes[n]), 0)
}

/** The starting state of the interaction: one delivery listed and partitioned, nothing written yet. */
export function initialCluster(): Cluster {
  return deliverAndList(emptyCluster())
}
