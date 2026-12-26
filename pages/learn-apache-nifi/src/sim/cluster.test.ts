import { describe, expect, it } from 'vitest'
import {
  chipLabel,
  diskCount,
  deliverAndList,
  duplicateCount,
  emptyCluster,
  initialCluster,
  offload,
  partitionOf,
  powerOff,
  powerOn,
  processRound,
  strandedCount,
  type Cluster,
  type NodeId,
  type LoadBalanceStrategy,
} from './cluster'
import { explainCluster } from './clusterExplain'

const total = (c: Cluster) =>
  Object.values(c.nodes).reduce((n, node) => n + node.queue.length + Object.values(node.waiting).flat().length, 0) +
  c.written.length
const onNode = (c: Cluster, n: NodeId) => c.nodes[n].queue.length
const waitingFor = (c: Cluster, n: NodeId) =>
  Object.values(c.nodes).reduce((s, node) => s + (node.waiting[n]?.length ?? 0), 0)

function drain(c: Cluster) {
  let s = c
  for (let i = 0; i < 20; i++) s = processRound(s)
  return s
}

describe('listing', () => {
  it('lists each file once on the primary node and partitions by site', () => {
    const c = initialCluster()
    expect(total(c)).toBe(12)
    for (const n of ['node-1', 'node-2', 'node-3'] as const) {
      expect(c.nodes[n].queue.every((f) => partitionOf(f.site, c) === n)).toBe(true)
    }
  })

  it('lists every file on every node when ListSFTP runs on all nodes, and writes duplicates', () => {
    const c = deliverAndList(emptyCluster('round-robin', 'all'))
    expect(total(c)).toBe(36)
    expect(duplicateCount(drain(c))).toBe(24)
  })

  it('lists only new files after a switch to all nodes, since the listing state is shared', () => {
    const c = deliverAndList({ ...initialCluster(), execution: 'all' })
    expect(total(c)).toBe(12 + 36)
  })

  it('sends everything to one node with single node, and to the next member once that node is offloaded', () => {
    const c = deliverAndList(emptyCluster('single'))
    expect(onNode(c, 'node-1')).toBe(12)
    const r = offload(drain(c), 'node-1')
    if (!r.ok) throw new Error(r.reason)
    const after = deliverAndList(r.cluster)
    expect(onNode(after, 'node-2')).toBe(12)
    expect(onNode(after, 'node-3')).toBe(0)
  })

  it('gives an offloaded node no new data', () => {
    const r = offload(drain(initialCluster()), 'node-3')
    if (!r.ok) throw new Error(r.reason)
    const c = deliverAndList(r.cluster)
    expect(onNode(c, 'node-3')).toBe(0)
    expect(onNode(c, 'node-1') + onNode(c, 'node-2')).toBe(12)
  })

  it('keeps everything on the primary node without load balancing', () => {
    const c = deliverAndList(emptyCluster('none'))
    expect(onNode(c, 'node-1')).toBe(12)
  })
})

describe('a node loses power', () => {
  const base = (strategy: LoadBalanceStrategy) => powerOff(deliverAndList(emptyCluster(strategy)), 'node-2')

  it.each(['partition', 'round-robin'] as const)('strands the FlowFiles already on its disk (%s)', (strategy) => {
    const before = deliverAndList(emptyCluster(strategy))
    const c = drain(powerOff(before, 'node-2'))
    expect(onNode(c, 'node-2')).toBe(onNode(before, 'node-2'))
    expect(strandedCount(c)).toBe(onNode(before, 'node-2'))
  })

  it('sends new data to the other nodes with round robin', () => {
    const c = deliverAndList(base('round-robin'))
    expect(waitingFor(c, 'node-2')).toBe(0)
    expect(onNode(c, 'node-2')).toBe(4)
  })

  it('makes new data for the dead node wait on the sender with partition by attribute', () => {
    const c = deliverAndList(base('partition'))
    expect(waitingFor(c, 'node-2')).toBe(3)
    expect(drain(c).nodes['node-1'].waiting['node-2']).toHaveLength(3)
  })

  it('moves FlowFiles waiting for the dead node to the connected nodes after a switch to round robin', () => {
    const waiting = deliverAndList(base('partition'))
    const c = processRound({ ...waiting, strategy: 'round-robin' })
    expect(waitingFor(c, 'node-2')).toBe(0)
    expect(total(c)).toBe(total(waiting))
    expect(onNode(c, 'node-2')).toBe(onNode(waiting, 'node-2'))
  })

  it('delivers what waited once the node is back, and loses nothing', () => {
    const c = drain(powerOn(drain(deliverAndList(base('partition'))), 'node-2'))
    expect(total(c)).toBe(24)
    expect(c.written).toHaveLength(24)
  })

  it('elects a new primary that continues the listing without duplicates', () => {
    const c = deliverAndList(powerOff(initialCluster(), 'node-1'))
    expect(c.primary).toBe('node-2')
    expect(total(c)).toBe(24)
    expect(duplicateCount(drain(powerOn(c, 'node-1')))).toBe(0)
  })
})

describe('offload', () => {
  it('is refused for a node that has already left, and powering that node off changes nothing', () => {
    const r = offload(initialCluster(), 'node-2')
    if (!r.ok) throw new Error(r.reason)
    expect(offload(r.cluster, 'node-2').ok).toBe(false)
    expect(powerOff(r.cluster, 'node-2')).toBe(r.cluster)
  })

  it('moves what other nodes held for the offloaded node too, and loses nothing', () => {
    const before = powerOn(deliverAndList(powerOff(initialCluster(), 'node-2')), 'node-2')
    expect(waitingFor(before, 'node-2')).toBe(3)
    const r = offload(before, 'node-2')
    if (!r.ok) throw new Error(r.reason)
    expect(r.moved).toBe(onNode(before, 'node-2'))
    expect(waitingFor(r.cluster, 'node-2')).toBe(0)
    expect(total(r.cluster)).toBe(total(before))
    const text = explainCluster({ kind: 'offload', node: 'node-2', moved: r.moved }, before, r.cluster).join(' ')
    expect(text).toContain('Partition by attribute now maps its sites')
  })

  it('says a reconnected node starts empty', () => {
    const r = offload(initialCluster(), 'node-2')
    if (!r.ok) throw new Error(r.reason)
    const after = powerOn(r.cluster, 'node-2')
    expect(explainCluster({ kind: 'power-on', node: 'node-2' }, r.cluster, after).join(' ')).toContain(
      'starts with nothing queued',
    )
  })

  it('is refused for a powered-off node', () => {
    const r = offload(powerOff(initialCluster(), 'node-2'), 'node-2')
    expect(r.ok).toBe(false)
  })

  it('moves a reachable node’s FlowFiles to the other nodes', () => {
    const c = initialCluster()
    const r = offload(c, 'node-2')
    if (!r.ok) throw new Error(r.reason)
    expect(r.moved).toBe(onNode(c, 'node-2'))
    expect(onNode(r.cluster, 'node-2')).toBe(0)
    expect(total(r.cluster)).toBe(12)
    expect(partitionOf(7, r.cluster)).not.toBe('node-2')
  })
})

describe('explanations', () => {
  it('says the FlowFiles on a dead node stay on its disk', () => {
    const before = initialCluster()
    const after = powerOff(before, 'node-2')
    expect(explainCluster({ kind: 'power-off', node: 'node-2' }, before, after).join(' ')).toContain(
      'stay on its own disk',
    )
  })

  it('says a single FlowFile stays on a node that loses power', () => {
    const before = processRound(initialCluster())
    expect(diskCount(before.nodes['node-3'])).toBe(1)
    expect(explainCluster({ kind: 'power-off', node: 'node-3' }, before, powerOff(before, 'node-3'))[0]).toContain(
      'Its 1 FlowFile stays on its own disk',
    )
  })

  it('says nothing is stranded when an empty node loses power', () => {
    const before = processRound(initialCluster())
    expect(diskCount(before.nodes['node-2'])).toBe(0)
    expect(explainCluster({ kind: 'power-off', node: 'node-2' }, before, powerOff(before, 'node-2'))[0]).toContain(
      'It had no FlowFiles on its disk',
    )
  })

  it('does not route anything when no node could list, and counts the backlog at the next listing', () => {
    const allOff = powerOff(powerOff(powerOff(emptyCluster('partition'), 'node-1'), 'node-2'), 'node-3')
    const missed = deliverAndList(allOff)
    const lines = explainCluster({ kind: 'deliver' }, allOff, missed)
    expect(lines[0]).toContain('no node could pick them up')
    expect(lines.join(' ')).not.toContain('Partition by site.id')
    const back = powerOn(missed, 'node-1')
    const text = explainCluster({ kind: 'deliver' }, back, deliverAndList(back)).join(' ')
    expect(text).toContain('together with the earlier files no node had listed')
    expect(text).toContain('24 files')
  })

  it('says partitioned data waits for the dead node', () => {
    const before = powerOff(initialCluster(), 'node-2')
    const after = deliverAndList(before)
    expect(explainCluster({ kind: 'deliver' }, before, after).join(' ')).toContain(
      '3 FlowFiles belong to a node that is down',
    )
  })

  it('says Round robin redirected only when FlowFiles waited for an unreachable node', () => {
    const waiting = deliverAndList(powerOff(initialCluster(), 'node-2'))
    const back = { ...powerOn(waiting, 'node-2'), strategy: 'round-robin' as const }
    expect(explainCluster({ kind: 'process' }, back, processRound(back)).join(' ')).not.toContain('Round robin sent')
    const senderOff = { ...powerOff(waiting, 'node-1'), strategy: 'round-robin' as const }
    expect(explainCluster({ kind: 'process' }, senderOff, processRound(senderOff)).join(' ')).not.toContain(
      'Round robin sent',
    )
    const down = { ...waiting, strategy: 'round-robin' as const }
    expect(explainCluster({ kind: 'process' }, down, processRound(down)).join(' ')).toContain('Round robin sent')
  })

  it('counts duplicate writes after listing on all nodes', () => {
    const before = deliverAndList(emptyCluster('none', 'all'))
    const after = processRound(before)
    expect(explainCluster({ kind: 'process' }, before, after).join(' ')).toContain(
      'duplicates from listing on all nodes',
    )
  })
})

describe('chip labels', () => {
  it('shows the site and the file number', () => {
    expect(chipLabel({ file: 'site-07/QC_B2412-02.csv', site: 7 })).toEqual({ site: 'site-07', number: '#02' })
  })
})
