// The sections in page order, for the jump list, the anchors and the tests. Goals are 1-based.
export interface SectionMeta {
  id: string
  heading: string
  goals: number[]
  reference?: boolean
}

export const SECTIONS: SectionMeta[] = [
  { id: 'twenty-sites', heading: 'Twenty sites and one lakehouse', goals: [6] },
  { id: 'flowfile', heading: 'A FlowFile, its processors and the three repositories', goals: [1] },
  { id: 'link-down', heading: 'When the link to the centre is down', goals: [2] },
  { id: 'delivery', heading: 'At-least-once delivery and the stateless engine', goals: [2] },
  { id: 'provenance', heading: 'Provenance, lineage and data integrity', goals: [3] },
  { id: 'one-flow', heading: 'One flow, twenty sites', goals: [4] },
  { id: 'cluster', heading: 'The central cluster', goals: [5] },
  { id: 'choosing', heading: 'Choosing a tool, and where NiFi sits', goals: [6] },
  { id: 'versioning', heading: 'Versioning flows', goals: [4], reference: true },
  { id: 'nifi-2', heading: 'What changed in NiFi 2', goals: [4], reference: true },
  { id: 'pitfalls', heading: 'Pitfalls', goals: [], reference: true },
  { id: 'sources', heading: 'Sources and versions', goals: [], reference: true },
]

export const section = (id: string) => SECTIONS.find((s) => s.id === id)!
