import type { ReactNode } from 'react'
import { SECTIONS } from '../sections'
import { SiteMap } from '../ui/SiteMap'

const GOALS = [
  'Describe NiFi’s model: a FlowFile (attributes plus content held by reference) moves through processors and bounded, persistent queues inside a running NiFi, one committed session at a time; say what the FlowFile, content and provenance repositories each hold and what survives a restart.',
  'Predict what happens when a destination or a network link slows or fails: which queues fill, which processors stop being scheduled, where the data waits, and what expiration, prioritizers, retries and failure routing change; say where duplicates arise, and what changes when a process group runs on the stateless engine.',
  'Answer “what happened to this file?” with provenance: read a lineage across fork, clone and join, decide whether replay is still possible, and say what provenance does not record.',
  'Run one flow at many sites: process groups, controller services and a parameter context per site, with the flow versioned in Git; recognize the NiFi 2 changes that affect an evaluation.',
  'Explain how a NiFi cluster splits the work (same flow on every node, each node’s own repositories, primary-node sources, load-balanced connections, ZooKeeper or Kubernetes leases) and predict what happens to queued data when a node fails.',
  'Decide between NiFi, Kafka Connect, Airflow and alternatives (Airbyte, Flink CDC, AWS Glue) for a given integration, justify it by model, whether data passes through the tool, trigger, state and delivery guarantees, and say where NiFi sits in a lakehouse, common-model or data-mesh architecture.',
]

export function Opening({ themeToggle }: { themeToggle: ReactNode }) {
  const story = SECTIONS.filter((s) => !s.reference)
  const reference = SECTIONS.filter((s) => s.reference)
  return (
    <header className="opening">
      <div className="opening-top">
        <h1>Apache NiFi, from site to lakehouse</h1>
        {themeToggle}
      </div>
      <p className="meta">
        For experienced developers who know Kafka, databases and pipelines and have read about NiFi but not run it.
        Covers NiFi 2.13.0 (released 26 November 2026); the comparison uses Kafka 4.4 (with Debezium on Kafka Connect),
        Airflow 3.4.1 and Flink CDC 3.7.0.
      </p>
      <p className="model">
        NiFi is a server that keeps running and carries your data while it moves. Each piece of data is a{' '}
        <strong>FlowFile</strong>: a map of attributes and a pointer to content bytes on disk.{' '}
        <strong>Processors</strong> take FlowFiles from bounded queues called <strong>connections</strong>, do one
        thing, and commit the result. Three local <strong>repositories</strong> make each step durable: one records
        where every FlowFile is, one holds the bytes, one records what happened to each FlowFile. Back pressure,
        provenance, at-least-once delivery and the way a cluster fails all follow from that.
      </p>
      <SiteMap />
      <div className="frame">
        <div>
          <h2 className="small-h">After this page you can</h2>
          <ol className="goals">
            {GOALS.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ol>
        </div>
        <div>
          <h2 className="small-h">Scope</h2>
          <p>
            In: the model, back pressure and failure routing, delivery guarantees and the stateless engine, provenance,
            running one flow at many sites, clustering, versioning, the NiFi 2 changes, and a comparison with Kafka
            Connect (and Debezium on it), Airflow, Airbyte, Flink CDC and AWS Glue. Pharma terms appear only where the
            example needs them.
          </p>
          <p>Out, with where to read on:</p>
          <ul className="scope-out">
            <li>
              Writing processors in Java or Python:{' '}
              <a href="https://nifi.apache.org/nifi-docs/developer-guide.html">Developer Guide</a>,{' '}
              <a href="https://nifi.apache.org/nifi-docs/python-developer-guide.html">Python Developer Guide</a>.
            </li>
            <li>
              Tuning, security setup, installation and operations:{' '}
              <a href="https://nifi.apache.org/nifi-docs/administration-guide.html">Administration Guide</a>.
            </li>
            <li>
              Repository internals (how content claims share files, checkpoints, swapping):{' '}
              <a href="https://nifi.apache.org/nifi-docs/nifi-in-depth.html">NiFi In Depth</a>.
            </li>
            <li>
              Site-to-Site (<a href="https://nifi.apache.org/nifi-docs/user-guide.html">User Guide</a>), MiNiFi (
              <a href="https://nifi.apache.org/projects/minifi/">MiNiFi project</a>), Expression Language (
              <a href="https://nifi.apache.org/nifi-docs/expression-language-guide.html">Expression Language Guide</a>)
              and RecordPath (<a href="https://nifi.apache.org/nifi-docs/record-path-guide.html">RecordPath Guide</a>)
              in detail.
            </li>
            <li>
              Regulatory advice. The page says what NiFi records; whether a flow meets GxP requirements is a validation
              question it does not answer.
            </li>
            <li>
              Data mesh and lakehouse design beyond a short framing:{' '}
              <a href="https://martinfowler.com/articles/data-mesh-principles.html">Dehghani</a>,{' '}
              <a href="https://www.cidrdb.org/cidr2021/papers/cidr2021_paper17.pdf">Armbrust et al.</a>
            </li>
          </ul>
        </div>
      </div>
      <nav className="jump" aria-label="On this page">
        <ul>
          {story.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.heading}</a>
            </li>
          ))}
        </ul>
        <span className="jump-ref" id="jump-ref">
          Reference
        </span>
        <ul aria-labelledby="jump-ref">
          {reference.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.heading}</a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
