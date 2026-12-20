// Shared mockup copy. Both directions show the same opening, sections and "Link down" interaction;
// only the look and the page flow differ. Section text is draft, not final.

export const TITLE = 'Apache NiFi, from site to lakehouse'

export const AUDIENCE =
  'For experienced developers who know Kafka, databases and pipelines, and have read about NiFi but not run it.'

export const VERSION =
  'Covers NiFi 2.13.0, Kafka 4.4 (Connect), Airflow 3.4.1 and Flink CDC 3.7.0, as of December 2026.'

export const MODEL =
  'NiFi is a server that keeps running and holds your data while it moves. Each piece of data is a FlowFile: attributes in memory and a pointer to content on disk. Processors take FlowFiles from bounded, persistent queues, do one thing, and commit the result; three local repositories record where each FlowFile is, its content, and what happened to it.'

export const GOALS = [
  'Describe NiFi’s model: a FlowFile (attributes plus content held by reference) moves through processors and bounded, persistent queues inside a running NiFi, one committed session at a time; say what the FlowFile, content and provenance repositories each hold and what survives a restart.',
  'Predict what happens when a destination or a network link slows or fails: which queues fill, which processors stop being scheduled, where the data waits, and what expiration, prioritizers, retries and failure routing change; say where duplicates arise, and what changes when a process group runs on the stateless engine.',
  'Answer “what happened to this file?” with provenance: read a lineage across fork, clone and join, decide whether replay is still possible, and say what provenance does not record.',
  'Run one flow at many sites: process groups, controller services and a parameter context per site, with the flow versioned in Git; recognise the NiFi 2 changes that affect an evaluation.',
  'Explain how a NiFi cluster splits the work (same flow on every node, each node’s own repositories, primary-node sources, load-balanced connections, ZooKeeper or Kubernetes leases) and predict what happens to queued data when a node fails.',
  'Decide between NiFi, Kafka Connect, Airflow and alternatives (Airbyte, Flink CDC, AWS Glue) for a given integration, justify it by model, whether data passes through the tool, trigger, state and delivery guarantees, and say where NiFi sits in a lakehouse, common-model or data-mesh architecture.',
]

export const SCOPE_IN =
  'The model (FlowFile, processors, connections, sessions, the three repositories), back pressure and failure routing, delivery guarantees and the stateless engine, provenance and replay, running one flow at many sites, clustering, and a comparison with Kafka Connect, Airflow, Airbyte, Flink CDC and AWS Glue.'

export const SCOPE_OUT: { text: string; href?: string; link?: string }[] = [
  {
    text: 'Custom processors in Java or Python:',
    link: 'Developer Guide',
    href: 'https://nifi.apache.org/nifi-docs/developer-guide.html',
  },
  {
    text: 'Performance tuning and operations:',
    link: 'Administration Guide',
    href: 'https://nifi.apache.org/nifi-docs/administration-guide.html',
  },
  {
    text: 'Repository internals:',
    link: 'NiFi In Depth',
    href: 'https://nifi.apache.org/nifi-docs/nifi-in-depth.html',
  },
  {
    text: 'Regulatory advice: the page says what NiFi records; whether a flow meets GxP requirements is a validation question.',
  },
]

/** Parts of the site-to-centre map that a section is about. */
export type MapPart = 'site' | 'send' | 'provenance' | 'params' | 'cluster' | 'all'

export const MAP_PART_LABEL: Record<MapPart, string> = {
  site: 'site-14 processors and queues',
  send: 'the send to the centre',
  provenance: 'the provenance repository',
  params: 'the site parameter context',
  cluster: 'the central cluster',
  all: 'the whole flow',
}

export interface Section {
  id: string
  heading: string
  /** Indexes into GOALS (0-based). */
  goals: number[]
  draft: string
  map: MapPart
  /** A: Link down (built in this mockup). B and C: placeholders. */
  interaction?: 'A' | 'B' | 'C'
  extra?: 'architecture' | 'provenance' | 'nifi2' | 'comparison' | 'versioning' | 'pitfalls'
  reference?: boolean
}

export const SECTIONS: Section[] = [
  {
    id: 'twenty-sites',
    heading: 'Twenty sites, one question',
    goals: [0, 1, 2, 3, 4, 5],
    map: 'all',
    draft:
      'A pharmaceutical company runs twenty production sites. Each has MES batch records, LIMS quality results, historian time series, ERP stock and file drops, in its own systems and field names. A NiFi per site collects, hashes and maps the data and keeps it on local disk while the link is down; a central NiFi cluster lands it in a lakehouse. “Any source to any target” is true; “it tracks the metadata” means attributes per FlowFile and provenance, not a catalog.',
    extra: 'architecture',
  },
  {
    id: 'flowfile',
    heading: 'A FlowFile, its processors and the three repositories',
    goals: [0],
    map: 'site',
    draft:
      'Follow QC_RESULTS_B2412-07.csv from site 14’s LIMS export folder. ListFile creates a FlowFile with filename, path and uuid but no content; FetchFile writes the content; CryptographicHashContent adds content.sha256; a clone to the raw archive shares the content; JoltTransformRecord writes the mapped content as a new claim. Each processor run is a session that commits or rolls back.',
    interaction: 'B',
  },
  {
    id: 'link-down',
    heading: 'When the link to the centre is down',
    goals: [1],
    map: 'site',
    draft:
      'A connection is a queue with two back pressure thresholds (10,000 FlowFiles and 1 GB by default), an expiration, prioritizers and a load-balance strategy. When a queue reaches a threshold, NiFi stops scheduling the processor that feeds it. Nothing is dropped: the data waits one hop further back, until it waits in the source.',
    interaction: 'A',
  },
  {
    id: 'delivery',
    heading: 'At-least-once delivery and the stateless engine',
    goals: [1],
    map: 'send',
    draft:
      'NiFi commits to its repositories, then acknowledges the source. A crash between the two delivers the data again, so the central load is idempotent on site.id, batch.id and result id. A process group on the stateless engine acknowledges the source only after the whole group finishes, and keeps nothing on disk in between.',
  },
  {
    id: 'provenance',
    heading: 'Provenance, lineage and data integrity',
    goals: [2],
    map: 'provenance',
    draft:
      'An auditor asks whether result 4711 from site 14 reached the lakehouse unchanged. Search provenance by batch.id, read CREATE, FETCH, ATTRIBUTES_MODIFIED, CLONE, CONTENT_MODIFIED and SEND, and compare the hash at receipt with the hash of the raw copy. Provenance keeps 24 hours or 1 GB by default, and records nothing about what happened before the LIMS export or after SEND.',
    interaction: 'B',
    extra: 'provenance',
  },
  {
    id: 'twenty-sites-one-flow',
    heading: 'One flow, twenty sites',
    goals: [3],
    map: 'params',
    draft:
      'The site collector is one versioned process group. Each site binds its own parameter context (site.id, export paths, the LIMS database URL, the historian endpoint, the mapping file); secrets come from a parameter provider. Field-name differences live in a per-site Jolt spec, not in twenty copies of the flow.',
  },
  {
    id: 'cluster',
    heading: 'The central cluster',
    goals: [4],
    map: 'cluster',
    draft:
      'Every node runs the same flow and keeps its own repositories; data is not replicated. ListSFTP runs on the primary node only, then a connection partitions by site.id or balances round robin. When a node loses power, its queued FlowFiles wait for it; offload works only while the node is reachable.',
    interaction: 'C',
  },
  {
    id: 'choosing',
    heading: 'Choosing a tool, and where NiFi sits',
    goals: [5],
    map: 'all',
    draft:
      'NiFi carries the data; Kafka Connect moves data in and out of Kafka; Airflow orchestrates tasks that move data elsewhere. Five decisions for this company, each with a runner-up and why it lost: site collection, Kafka to Iceberg, nightly cross-site trending, ERP replication and a SaaS quality system.',
    extra: 'comparison',
  },
  {
    id: 'versioning',
    heading: 'Versioning flows',
    goals: [3],
    map: 'params',
    draft:
      'A process group versioned through a Git-based flow registry client (GitHub, GitLab, Bitbucket, Azure DevOps, Gitea). What goes into Git and what stays in the instance. NiFi Registry is deprecated since February 2026.',
    extra: 'versioning',
    reference: true,
  },
  {
    id: 'nifi-2',
    heading: 'What changed in NiFi 2',
    goals: [3],
    map: 'all',
    draft:
      'The 1.x to 2.x changes that matter for an evaluation, and Python processors in one paragraph: a separate Python process per processor, beta and disabled by default in 2.13.',
    extra: 'nifi2',
    reference: true,
  },
  {
    id: 'pitfalls',
    heading: 'Pitfalls',
    goals: [0, 1, 2, 3, 4, 5],
    map: 'all',
    draft: 'Common mistakes about NiFi, each with what actually happens.',
    extra: 'pitfalls',
    reference: true,
  },
  {
    id: 'sources',
    heading: 'Sources and versions',
    goals: [],
    map: 'all',
    draft:
      'Primary sources per section: the NiFi 2.13 User Guide, Administration Guide and NiFi In Depth, the Kafka Connect, Airflow, Flink CDC, Airbyte and AWS Glue documentation, and the MHRA and FDA data integrity guidance.',
    reference: true,
  },
]

export const LINK_DOWN_PREDICT =
  'Site 14 loses its link for six hours. Which processor stops first, and where are the LIMS files at the end?'

export const ARCHITECTURE_NOTE =
  'A lakehouse is where data is stored and queried; a common model is a modelling step at ingestion; a data mesh is an ownership model. They combine. For twenty similar sites: one lakehouse, a small common model with the raw site data kept next to it, and no mesh yet.'

export const ARCHITECTURE_LINK = { id: 'choosing', text: 'The reasons are in “Choosing a tool, and where NiFi sits”.' }

export const PLACEHOLDER: Record<'B' | 'C', string> = {
  B: 'Interaction B, follow one result: step a LIMS file through the flow with the FlowFile, the content repository and the provenance events side by side, then age it until replay is no longer possible.',
  C: 'Interaction C, where the FlowFiles are: three central nodes, a load-balance strategy to pick, and a node to power off.',
}

/** Sample rows in the columns of NiFi's provenance table. */
export const PROVENANCE_COLS = ['Date/Time', 'Type', 'FlowFile UUID', 'Filename', 'Size', 'Component Name']
export const PROVENANCE_ROWS: string[][] = [
  ['12/20/2026 09:31:02.114 UTC', 'CREATE', '3f9c1a2e-…', 'QC_RESULTS_B2412-07.csv', '0 bytes', 'ListFile'],
  ['12/20/2026 09:31:02.381 UTC', 'FETCH', '3f9c1a2e-…', 'QC_RESULTS_B2412-07.csv', '48 KB', 'FetchFile'],
  [
    '12/20/2026 09:31:02.402 UTC',
    'ATTRIBUTES_MODIFIED',
    '3f9c1a2e-…',
    'QC_RESULTS_B2412-07.csv',
    '48 KB',
    'Hash content',
  ],
  ['12/20/2026 09:31:02.419 UTC', 'CLONE', '3f9c1a2e-…', 'QC_RESULTS_B2412-07.csv', '48 KB', 'Hash content'],
  [
    '12/20/2026 09:31:02.655 UTC',
    'CONTENT_MODIFIED',
    '8b07d4c1-…',
    'QC_RESULTS_B2412-07.csv',
    '31 KB',
    'Map to common model',
  ],
  ['12/20/2026 09:31:03.020 UTC', 'SEND', '8b07d4c1-…', 'QC_RESULTS_B2412-07.csv', '31 KB', 'Send to centre'],
]

export const PITFALLS: [string, string][] = [
  [
    'Back pressure drops data.',
    'It stops scheduling the processor before the full queue; the data waits. Only expiration, auto-terminate or an explicit drop remove data.',
  ],
  ['A NiFi cluster replicates data.', 'Nodes share the flow, not the data. Queued FlowFiles live on one node’s disks.'],
  [
    'NiFi queues are like Kafka topics.',
    'A FlowFile in a queue goes to one processor and has no offset. Only provenance replay can send it again, while its content is still archived.',
  ],
  [
    'Provenance is a metadata catalog.',
    'It records what happened to each FlowFile inside this NiFi, for as long as retention allows.',
  ],
]

export const NIFI2_ROWS: [string, string, string][] = [
  ['Java', '8 or 11', '21'],
  ['Flow sharing', 'Templates', 'Flow definitions, registry clients'],
  ['Variables', 'Variable Registry', 'Parameter contexts'],
  ['Flow versioning', 'NiFi Registry', 'Git-based registry clients'],
  ['Leader election', 'ZooKeeper', 'ZooKeeper or Kubernetes Leases'],
]

export const VERSIONING_ROWS: [string, string][] = [
  ['Processors, connections, properties', 'Sensitive parameter values'],
  ['Parameter names and non-sensitive defaults', 'Per-site parameter values'],
  ['Controller service configuration', 'Run state and queued data'],
]

export const COMPARISON_COLS = ['NiFi', 'Kafka Connect', 'Airflow', 'Airbyte', 'Flink CDC', 'AWS Glue']
export const COMPARISON_ROWS: string[][] = [
  [
    'Model',
    'Dataflow graph',
    'Connectors around Kafka',
    'Task orchestrator',
    'Connector syncs',
    'CDC pipelines on Flink',
    'Managed Spark jobs',
  ],
  ['Data passes through it', 'Yes, stored while in flight', 'Yes, via Kafka', 'No, tasks move it', 'Yes', 'Yes', 'Yes'],
  [
    'Trigger',
    'Continuous, timer or CRON',
    'Continuous',
    'Schedule or event',
    'Schedule',
    'Continuous',
    'Schedule or event',
  ],
  [
    'Delivery',
    'At-least-once',
    'At-least-once; exactly-once for some sinks',
    'Per task',
    'Per sync',
    'Exactly-once with checkpoints',
    'Per job, bookmarks',
  ],
]
