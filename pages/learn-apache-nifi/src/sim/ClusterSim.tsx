import { useState } from 'react'
import { ActionButton } from '../ui/ActionButton'
import { Explanation } from '../ui/Explanation'
import { Simplifies } from '../ui/Simplifies'
import { ToggleGroup } from '../ui/ToggleGroup'
import {
  chipLabel,
  deliverAndList,
  duplicateCount,
  FILES_PER_DELIVERY,
  initialCluster,
  NODES,
  offload,
  PER_ROUND,
  powerOff,
  powerOn,
  processRound,
  STRATEGY_LABEL,
  view,
  type Cluster,
  type ClusterFlowFile,
  type Execution,
  type LoadBalanceStrategy,
  type NodeId,
  type NodeView,
} from './cluster'
import { explainCluster, type ClusterAction } from './clusterExplain'
import { agree, plural } from './format'

interface ClusterRun {
  cluster: Cluster
  explanation: string[]
}

function start(): ClusterRun {
  const cluster = initialCluster()
  return { cluster, explanation: explainCluster({ kind: 'start' }, cluster, cluster) }
}

// Names set as code in the explanations: processors, the partition attribute, nodes.
const CODE_NAMES = ['ListSFTP', 'FetchSFTP', 'site.id', ...NODES]

const SIMPLIFIES = [
  'Partition by attribute uses a fixed site-to-node mapping; NiFi uses consistent hashing.',
  'Single node picks the first node in the cluster here; in NiFi the node is picked for you and is not configurable.',
  `Each node fetches and writes ${PER_ROUND} files per round. FetchSFTP and the lakehouse writes are one step.`,
  'Offload is one action; in NiFi you disconnect the node first. Heartbeats, elections and their timing are not modelled.',
]

function Chips({ flowfiles }: { flowfiles: ClusterFlowFile[] }) {
  return (
    <ul className="chips">
      {flowfiles.map((f) => (
        <li key={f.id} className="chip">
          {chipLabel(f).site}
          <span className="chip-file"> {chipLabel(f).number}</span>
        </li>
      ))}
    </ul>
  )
}

const STATUS_TEXT = {
  connected: 'connected',
  'powered-off': 'powered off, unreachable',
  offloaded: 'offloaded, out of the cluster',
}

type NodeRequest = 'power-off' | 'power-on' | 'offload'

/**
 * One node. Its two buttons stay in place when the node's state changes, so keyboard focus is not lost:
 * the power button changes its label, and Offload turns off once the node has left the cluster.
 */
function NodeCard({ node, request }: { node: NodeView; request: (r: NodeRequest, n: NodeId) => void }) {
  const isUp = node.status === 'connected'
  const powerLabel = isUp ? 'Power off' : node.status === 'powered-off' ? 'Power on' : 'Reconnect'
  return (
    <li className={`node is-${node.status}`} data-node={node.id}>
      <p className="node-head">
        <strong>{node.id}</strong>
        {node.isPrimary && <span className="mark">primary</span>}
        <span className="node-status">{STATUS_TEXT[node.status]}</span>
      </p>
      <p className="node-disk">
        On {node.id}’s disk: {plural(node.queued.length, 'FlowFile')} queued for FetchSFTP
      </p>
      <Chips flowfiles={node.queued} />
      {node.waitingFor.map((w) => (
        <div key={w.node} className="node-waiting">
          <p>
            Waiting for {w.node}: {w.flowfiles.length}
          </p>
          <Chips flowfiles={w.flowfiles} />
        </div>
      ))}
      <div className="ctl-buttons">
        <button type="button" onClick={() => request(isUp ? 'power-off' : 'power-on', node.id)}>
          {powerLabel} {node.id}
        </button>
        <ActionButton
          enabled={node.status !== 'offloaded'}
          onClick={() => request('offload', node.id)}
          describedBy={node.status === 'offloaded' ? `offloaded-${node.id}` : undefined}
        >
          Offload {node.id}
        </ActionButton>
      </div>
      {node.status === 'offloaded' && (
        <p className="ctl-note" id={`offloaded-${node.id}`}>
          Offload is off: {node.id} has already left the cluster.
        </p>
      )}
    </li>
  )
}

/** Interaction C: a three-node central cluster, the shared SFTP drop zone, and a node that fails. */
export function ClusterSim() {
  const [run, setRun] = useState<ClusterRun>(start)
  const { cluster } = run

  /** Applies a change to the latest cluster, so the new state and its explanation come from the same snapshot. */
  const act = (change: (c: Cluster) => { action: ClusterAction; next: Cluster }) =>
    setRun((r) => {
      const { action, next } = change(r.cluster)
      return { cluster: next, explanation: explainCluster(action, r.cluster, next) }
    })

  const request = (r: NodeRequest, node: NodeId) =>
    act((c) => {
      if (r === 'power-off') return { action: { kind: 'power-off', node }, next: powerOff(c, node) }
      if (r === 'power-on') return { action: { kind: 'power-on', node }, next: powerOn(c, node) }
      const result = offload(c, node)
      return result.ok
        ? { action: { kind: 'offload', node, moved: result.moved }, next: result.cluster }
        : { action: { kind: 'offload-refused', reason: result.reason }, next: c }
    })

  const strategies = (Object.keys(STRATEGY_LABEL) as LoadBalanceStrategy[]).map((s) => ({
    value: s,
    label: STRATEGY_LABEL[s],
  }))
  const executions: { value: Execution; label: string }[] = [
    { value: 'primary', label: 'Primary node' },
    { value: 'all', label: 'All nodes' },
  ]
  const deliveredFileCount = cluster.dropZone.length
  const dups = duplicateCount(cluster)

  return (
    <section className="sim cl" aria-labelledby="cl-title">
      <h3 id="cl-title">The central cluster and the SFTP drop zone</h3>
      <div className="cl-setup">
        <ToggleGroup
          legend={
            <>
              Load Balance Strategy of the connection after <code>ListSFTP</code>
            </>
          }
          options={strategies}
          value={cluster.strategy}
          onChange={(strategy) => act((c) => ({ action: { kind: 'strategy', strategy }, next: { ...c, strategy } }))}
        />
        <ToggleGroup
          legend={
            <>
              Execution of <code>ListSFTP</code>
            </>
          }
          options={executions}
          value={cluster.execution}
          onChange={(execution) =>
            act((c) => ({ action: { kind: 'execution', execution }, next: { ...c, execution } }))
          }
        />
      </div>
      <div className="cl-board">
        <div className="cl-model">
          <p className="cl-end">
            <span className="end-name">
              SFTP drop zone <code>/dropzone</code>
            </span>
            <span>{deliveredFileCount} files delivered so far, from sites 1 to 20</span>
          </p>
          <ul className="nodes" aria-label="Cluster nodes">
            {view(cluster).map((n) => (
              <NodeCard key={n.id} node={n} request={request} />
            ))}
          </ul>
          <p className="cl-end">
            <span className="end-name">lakehouse</span>
            <span>
              {plural(cluster.written.length, 'file')} written
              {dups > 0 && (
                <strong className="cl-dups">
                  , {dups} of them {agree(dups, 'a duplicate', 'duplicates')}
                </strong>
              )}
            </span>
          </p>
        </div>
        <div className="cl-side">
          <div className="ctl-buttons cl-actions">
            <button
              type="button"
              onClick={() => act((c) => ({ action: { kind: 'deliver' }, next: deliverAndList(c) }))}
            >
              {FILES_PER_DELIVERY} files arrive, ListSFTP runs
            </button>
            <button type="button" onClick={() => act((c) => ({ action: { kind: 'process' }, next: processRound(c) }))}>
              Nodes process one round
            </button>
            <button type="button" onClick={() => setRun(start())}>
              Reset
            </button>
          </div>
          <Explanation id="cl-explain" lines={run.explanation} codeNames={CODE_NAMES} />
          <Simplifies items={SIMPLIFIES} />
        </div>
      </div>
    </section>
  )
}
