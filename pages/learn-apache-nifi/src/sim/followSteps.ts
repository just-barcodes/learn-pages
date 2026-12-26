// The steps of "Follow one result": what each processor's committed session does to the file.
import type { Step } from './follow'
import { KB, MB } from './format'

const SITE_TOPIC_RAW = 'lims.raw'
const SITE_TOPIC_MAPPED = 'lims.common'
export const FILE = 'QC_RESULTS_B2412-07.csv'
export const HASH = '9f2c41d07b8e6a3d5c12e0f4a7b9d2c6e81f03a5b4c7d9e2f6a1b3c5d7e9f0a2'
export const UUID = {
  A: '3f9c1a2e-7d41-4b8e-9a6c-2e5f0d8b1c47',
  B: 'c41e8a07-2b9d-4f13-8e6a-71d0c5b3a9f2',
  C: '8b07d4c1-5e2a-4c96-b3f8-0a6d9e1c7b54',
  D: 'e2a65f19-4c07-4d8b-a1e3-9b7c0f2d6e38',
  E: '5d9b3c80-1f6e-4a27-9c4d-e8b2a7f05c13',
  F: 'a7c2e094-6b1d-4e58-8f3a-c0d9b4e71a26',
}

const listed: Record<string, string> = {
  filename: FILE,
  path: './',
  'absolute.path': '/data/lims/export/',
  'file.size': String(48 * KB),
}

const hashed = { ...listed, 'content_SHA-256': HASH }
const withSite = { ...hashed, 'site.id': '14' }
const extracted = { ...withSite, 'batch.id': 'B2412-07' }
const mapped = { ...extracted, 'record.count': '12', 'mime.type': 'application/json' }
const merged = { 'record.count': '8400', 'merge.count': '700', 'mime.type': 'application/vnd.apache.parquet' }
const kafkaHeaders = { filename: FILE, 'site.id': '14', 'batch.id': 'B2412-07', 'content_SHA-256': HASH }
/** The attributes PublishKafka sends as Kafka headers: the only link between the site's and the centre's provenance. */
const KAFKA_HEADER_NAMES = Object.keys(kafkaHeaders)
/** The header names as an English list, for the texts that name them. */
export const KAFKA_HEADERS_TEXT = new Intl.ListFormat('en-GB').format(KAFKA_HEADER_NAMES)

const t = (s: string) => `12/20/2026 ${s} UTC`

export const STEPS: Step[] = [
  {
    instance: 'site-14',
    component: 'ListFile',
    type: 'ListFile',
    text: 'ListFile sees the new file in /data/lims/export and creates a FlowFile for it: attributes only, no content. ListFile writes the file name, path and size; NiFi adds the uuid.',
    ifKilled:
      'Kill NiFi now: FlowFile A comes back in the listed queue from the FlowFile repository. ListFile’s stored state remembers it listed the file, so it is not listed twice.',
    change: {
      put: [{ uuid: UUID.A, name: 'A', instance: 'site-14', attributes: listed, claim: null, queue: 'listed' }],
      events: [
        {
          time: t('09:31:02.114'),
          type: 'CREATE',
          flowfile: UUID.A,
          instance: 'site-14',
          component: 'ListFile',
          size: 0,
          attributes: listed,
          claim: null,
          replayInto: null,
        },
      ],
    },
  },
  {
    instance: 'site-14',
    component: 'FetchFile',
    type: 'FetchFile',
    text: 'FetchFile reads /data/lims/export/QC_RESULTS_B2412-07.csv and streams it into the content repository. The FlowFile now points to those bytes, content claim c1; its attributes did not change.',
    ifKilled:
      'Kill NiFi now: A is restored in the fetched queue, pointing to claim c1. Had NiFi died while FetchFile was still writing, the half-written claim would be dropped and A would return to listed.',
    change: {
      put: [{ uuid: UUID.A, name: 'A', instance: 'site-14', attributes: listed, claim: 'c1', queue: 'fetched' }],
      claims: [{ id: 'c1', label: 'LIMS export as received (CSV)', bytes: 48 * KB, instance: 'site-14' }],
      events: [
        {
          time: t('09:31:02.381'),
          type: 'FETCH',
          flowfile: UUID.A,
          instance: 'site-14',
          component: 'FetchFile',
          size: 48 * KB,
          attributes: listed,
          claim: 'c1',
          replayInto: { connection: 'listed', feeds: 'FetchFile', branch: 'both' },
          details: 'Replaced content of FlowFile with contents of file:/data/lims/export/QC_RESULTS_B2412-07.csv',
        },
      ],
    },
  },
  {
    instance: 'site-14',
    component: 'Hash content',
    type: 'CryptographicHashContent',
    text: 'CryptographicHashContent reads the bytes once and writes the SHA-256 hash to the attribute content_SHA-256. The content is not touched.',
    ifKilled:
      'Kill NiFi now: A comes back in hashed with content_SHA-256 set, because the attribute change was committed with the session.',
    change: {
      put: [{ uuid: UUID.A, name: 'A', instance: 'site-14', attributes: hashed, claim: 'c1', queue: 'hashed' }],
      events: [
        {
          time: t('09:31:02.402'),
          type: 'ATTRIBUTES_MODIFIED',
          flowfile: UUID.A,
          instance: 'site-14',
          component: 'Hash content',
          size: 48 * KB,
          attributes: hashed,
          claim: 'c1',
          replayInto: { connection: 'fetched', feeds: 'Hash content', branch: 'both' },
        },
      ],
    },
  },
  {
    instance: 'site-14',
    component: 'Set site.id',
    type: 'UpdateAttribute',
    text: 'UpdateAttribute sets site.id from the per-site parameter #{site.id} (see One flow, twenty sites). Every site runs this same processor with its own value.',
    ifKilled: 'Kill NiFi now: A comes back in tagged with site.id set.',
    change: {
      put: [{ uuid: UUID.A, name: 'A', instance: 'site-14', attributes: withSite, claim: 'c1', queue: 'tagged' }],
      events: [
        {
          time: t('09:31:02.409'),
          type: 'ATTRIBUTES_MODIFIED',
          flowfile: UUID.A,
          instance: 'site-14',
          component: 'Set site.id',
          size: 48 * KB,
          attributes: withSite,
          claim: 'c1',
          replayInto: { connection: 'hashed', feeds: 'Set site.id', branch: 'both' },
        },
      ],
    },
  },
  {
    instance: 'site-14',
    component: 'Extract batch.id',
    type: 'ExtractText',
    text: 'ExtractText reads the batch number from the file’s header line into batch.id, so routing and searching later use this attribute instead of reading the content again. Its matched relationship has two connections, one to the raw branch and one to the mapping branch, so NiFi clones the FlowFile in the same session. Clone B gets a new uuid and a copy of the attributes, and points to the same content claim c1: no bytes are copied.',
    ifKilled:
      'Kill NiFi now: A comes back in to mapping and B in to raw archive, both with batch.id and pointing to c1. Had NiFi died before this session committed, A would return to tagged without batch.id and B would not exist.',
    change: {
      put: [
        { uuid: UUID.A, name: 'A', instance: 'site-14', attributes: extracted, claim: 'c1', queue: 'to mapping' },
        { uuid: UUID.B, name: 'B', instance: 'site-14', attributes: extracted, claim: 'c1', queue: 'to raw archive' },
      ],
      events: [
        {
          time: t('09:31:02.416'),
          type: 'ATTRIBUTES_MODIFIED',
          flowfile: UUID.A,
          instance: 'site-14',
          component: 'Extract batch.id',
          size: 48 * KB,
          attributes: extracted,
          claim: 'c1',
          replayInto: { connection: 'tagged', feeds: 'Extract batch.id', branch: 'both' },
        },
        {
          time: t('09:31:02.416'),
          type: 'CLONE',
          flowfile: UUID.A,
          instance: 'site-14',
          component: 'Extract batch.id',
          size: 48 * KB,
          children: [UUID.B],
          attributes: extracted,
          claim: 'c1',
          replayInto: { connection: 'tagged', feeds: 'Extract batch.id', branch: 'both' },
        },
      ],
    },
  },
  {
    instance: 'site-14',
    component: 'Map to common model',
    type: 'JoltTransformRecord',
    text: 'A record reader reads the content as records, here one per CSV row. JoltTransformRecord applies site 14’s mapping to each record, adds site.id, batch.id, filename and content_SHA-256 as fields (its spec can read FlowFile attributes), and writes the result as a new FlowFile C with new content claim c2 (copy on write). The original A goes to the original relationship, which is auto-terminated, so A leaves the flow. c1 stays: B still points to it.',
    ifKilled:
      'Kill NiFi now: C comes back in mapped with c2, B in to raw archive with c1. A is gone, as committed. Two copies of the data exist now: the raw bytes and the mapped bytes.',
    change: {
      put: [{ uuid: UUID.C, name: 'C', instance: 'site-14', attributes: mapped, claim: 'c2', queue: 'mapped' }],
      remove: [UUID.A],
      claims: [{ id: 'c2', label: 'mapped to the common model (JSON)', bytes: 31 * KB, instance: 'site-14' }],
      events: [
        {
          time: t('09:31:02.655'),
          type: 'FORK',
          flowfile: UUID.A,
          instance: 'site-14',
          component: 'Map to common model',
          size: 48 * KB,
          children: [UUID.C],
          attributes: extracted,
          claim: 'c1',
          replayInto: { connection: 'to mapping', feeds: 'Map to common model', branch: 'mapped' },
        },
        {
          time: t('09:31:02.655'),
          type: 'CONTENT_MODIFIED',
          flowfile: UUID.C,
          instance: 'site-14',
          component: 'Map to common model',
          size: 31 * KB,
          attributes: mapped,
          claim: 'c2',
          replayInto: { connection: 'to mapping', feeds: 'Map to common model', branch: 'mapped' },
          details: 'Modified With jolt-transform-chain',
        },
        {
          time: t('09:31:02.655'),
          type: 'DROP',
          flowfile: UUID.A,
          instance: 'site-14',
          component: 'Map to common model',
          size: 48 * KB,
          attributes: extracted,
          claim: 'c1',
          replayInto: { connection: 'to mapping', feeds: 'Map to common model', branch: 'mapped' },
          details: 'Auto-Terminated by original Relationship',
        },
      ],
    },
  },
  {
    instance: 'site-14',
    component: 'Send raw',
    type: 'PublishKafka',
    text: `PublishKafka sends B’s bytes unchanged to the topic ${SITE_TOPIC_RAW} at the centre, with ${KAFKA_HEADERS_TEXT} as Kafka headers (its FlowFile Attribute Header Pattern selects them). Once Kafka acknowledges, the session commits and B leaves the flow. c1 has no FlowFile left, so it moves to the content archive.`,
    ifKilled: `Kill NiFi now: B is gone and the record is in Kafka. Had NiFi died after Kafka acknowledged but before the commit, B would come back and be sent again: a duplicate in ${SITE_TOPIC_RAW}.`,
    change: {
      remove: [UUID.B],
      events: [
        {
          time: t('09:31:03.020'),
          type: 'SEND',
          flowfile: UUID.B,
          instance: 'site-14',
          component: 'Send raw',
          size: 48 * KB,
          attributes: extracted,
          claim: 'c1',
          replayInto: { connection: 'to raw archive', feeds: 'Send raw', branch: 'raw' },
        },
        {
          time: t('09:31:03.020'),
          type: 'DROP',
          flowfile: UUID.B,
          instance: 'site-14',
          component: 'Send raw',
          size: 48 * KB,
          attributes: extracted,
          claim: 'c1',
          replayInto: { connection: 'to raw archive', feeds: 'Send raw', branch: 'raw' },
          details: 'Auto-Terminated by success Relationship',
        },
      ],
    },
  },
  {
    instance: 'site-14',
    component: 'Send mapped',
    type: 'PublishKafka',
    text: `A second PublishKafka sends C to ${SITE_TOPIC_MAPPED} with the same headers. Both FlowFiles have left site 14’s flow. What remains on site 14 is provenance and, for a while, the archived content.`,
    ifKilled:
      'Kill NiFi now: no FlowFile for this file is left in site 14’s queues. Its provenance events and archived claims are on disk and survive.',
    change: {
      remove: [UUID.C],
      events: [
        {
          time: t('09:31:03.044'),
          type: 'SEND',
          flowfile: UUID.C,
          instance: 'site-14',
          component: 'Send mapped',
          size: 31 * KB,
          attributes: mapped,
          claim: 'c2',
          replayInto: { connection: 'mapped', feeds: 'Send mapped', branch: 'mapped' },
        },
        {
          time: t('09:31:03.044'),
          type: 'DROP',
          flowfile: UUID.C,
          instance: 'site-14',
          component: 'Send mapped',
          size: 31 * KB,
          attributes: mapped,
          claim: 'c2',
          replayInto: { connection: 'mapped', feeds: 'Send mapped', branch: 'mapped' },
          details: 'Auto-Terminated by success Relationship',
        },
      ],
    },
  },
  {
    instance: 'central',
    component: 'Consume site data',
    type: 'ConsumeKafka',
    text: 'On the central cluster, ConsumeKafka reads from both topics and creates two new FlowFiles, D (raw) and E (mapped), with the Kafka headers as attributes (its Header Name Pattern selects them). These are new uuids in a different NiFi: the site’s provenance and the centre’s are not linked. Only the attributes connect them.',
    ifKilled:
      'Kill the central node now: D and E come back from its FlowFile repository. ConsumeKafka committed the offsets after its session, so Kafka will not deliver them again.',
    change: {
      put: [
        {
          uuid: UUID.D,
          name: 'D',
          instance: 'central',
          attributes: { ...kafkaHeaders, 'kafka.topic': SITE_TOPIC_RAW },
          claim: 'c3',
          queue: 'raw in',
        },
        {
          uuid: UUID.E,
          name: 'E',
          instance: 'central',
          attributes: { ...kafkaHeaders, 'kafka.topic': SITE_TOPIC_MAPPED },
          claim: 'c4',
          queue: 'mapped in',
        },
      ],
      claims: [
        { id: 'c3', label: 'raw bytes, received from Kafka', bytes: 48 * KB, instance: 'central' },
        { id: 'c4', label: 'mapped records, received from Kafka', bytes: 31 * KB, instance: 'central' },
      ],
      events: [
        {
          time: t('09:31:03.310'),
          type: 'RECEIVE',
          flowfile: UUID.D,
          instance: 'central',
          component: 'Consume site data',
          size: 48 * KB,
          attributes: { ...kafkaHeaders, 'kafka.topic': SITE_TOPIC_RAW },
          claim: 'c3',
          replayInto: null,
        },
        {
          time: t('09:31:03.312'),
          type: 'RECEIVE',
          flowfile: UUID.E,
          instance: 'central',
          component: 'Consume site data',
          size: 31 * KB,
          attributes: { ...kafkaHeaders, 'kafka.topic': SITE_TOPIC_MAPPED },
          claim: 'c4',
          replayInto: null,
        },
      ],
    },
  },
  {
    instance: 'central',
    component: 'Merge results',
    type: 'MergeRecord',
    text: 'MergeRecord joins E with 699 other mapped FlowFiles into one FlowFile F, so the lakehouse gets one larger file instead of 700 small ones. F has E and the others as parents.',
    ifKilled:
      'Kill the central node now: F comes back in merged; E and the other parents are gone, as committed. The bin MergeRecord was filling before the commit would come back as its input FlowFiles.',
    change: {
      put: [
        {
          uuid: UUID.F,
          name: 'F',
          instance: 'central',
          attributes: merged,
          claim: 'c5',
          queue: 'merged',
        },
      ],
      remove: [UUID.E],
      claims: [{ id: 'c5', label: '700 merged results (Parquet)', bytes: 9 * MB, instance: 'central' }],
      events: [
        {
          time: t('09:36:00.008'),
          type: 'JOIN',
          flowfile: UUID.F,
          instance: 'central',
          component: 'Merge results',
          size: 9 * MB,
          parents: [UUID.E, '699 others'],
          attributes: merged,
          claim: 'c5',
          replayInto: { connection: 'mapped in', feeds: 'Merge results', branch: 'mapped' },
        },
        {
          time: t('09:36:00.008'),
          type: 'DROP',
          flowfile: UUID.E,
          instance: 'central',
          component: 'Merge results',
          size: 31 * KB,
          attributes: { ...kafkaHeaders, 'kafka.topic': SITE_TOPIC_MAPPED },
          claim: 'c4',
          replayInto: { connection: 'mapped in', feeds: 'Merge results', branch: 'mapped' },
          details: 'Auto-Terminated by original Relationship',
        },
      ],
    },
  },
  {
    instance: 'central',
    component: 'Write to lakehouse',
    type: 'PutS3Object, PutIcebergRecord',
    text: 'PutS3Object writes D’s bytes unchanged to the fixed key raw/site-14/QC_RESULTS_B2412-07.csv, built from the site.id and filename attributes, with content_SHA-256 as object metadata; writing them twice gives the same object. PutIcebergRecord appends F’s records to the quality_results table; it has no upsert. Each processor records a SEND for the write and a DROP when it ends the FlowFile: the DROP is the last event this NiFi records for the file. What the lakehouse does with the data later is outside provenance.',
    ifKilled:
      'Kill the central node now: nothing for this file is left in the queues. Had it died between the write and the commit, D and F would be written again on restart. The raw copy lands on the same key; the table would get the records a second time, so the lakehouse removes duplicates with a MERGE keyed on site.id, batch.id and the result id.',
    change: {
      remove: [UUID.D, UUID.F],
      events: [
        {
          time: t('09:36:01.120'),
          type: 'SEND',
          flowfile: UUID.D,
          instance: 'central',
          component: 'Write raw copy',
          size: 48 * KB,
          attributes: { ...kafkaHeaders, 'kafka.topic': SITE_TOPIC_RAW },
          claim: 'c3',
          replayInto: { connection: 'raw in', feeds: 'Write raw copy', branch: 'raw' },
        },
        {
          time: t('09:36:01.121'),
          type: 'DROP',
          flowfile: UUID.D,
          instance: 'central',
          component: 'Write raw copy',
          size: 48 * KB,
          attributes: { ...kafkaHeaders, 'kafka.topic': SITE_TOPIC_RAW },
          claim: 'c3',
          replayInto: { connection: 'raw in', feeds: 'Write raw copy', branch: 'raw' },
          details: 'Auto-Terminated by success Relationship',
        },
        {
          time: t('09:36:02.481'),
          type: 'SEND',
          flowfile: UUID.F,
          instance: 'central',
          component: 'Write to table',
          size: 9 * MB,
          attributes: merged,
          claim: 'c5',
          replayInto: { connection: 'merged', feeds: 'Write to table', branch: 'mapped' },
        },
        {
          time: t('09:36:02.483'),
          type: 'DROP',
          flowfile: UUID.F,
          instance: 'central',
          component: 'Write to table',
          size: 9 * MB,
          attributes: merged,
          claim: 'c5',
          replayInto: { connection: 'merged', feeds: 'Write to table', branch: 'mapped' },
          details: 'Auto-Terminated by success Relationship',
        },
      ],
    },
  },
]
