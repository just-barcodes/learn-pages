// Interaction A (scan channel), mockup model. Twelve scans of three parcels go through one
// channel; the model works out which consumer receives which scan, in which order, and what
// breaks. Time is counted in processing slots, not milliseconds; SIMPLIFIES tells the reader
// what else it simplifies.

/** Shown under the scan channel: where the model departs from real brokers. */
export const SIMPLIFIES =
  'Simplified: instances run at the same speed, partitions come from a fixed key table instead of a hash, the queue hands out scans round robin and redelivers like SQS, and pub/sub here keeps nothing (like NATS core or Redis Pub/Sub; Google Pub/Sub and JetStream store messages).'

export type ChannelKind = 'log' | 'queue' | 'pubsub'
export type PartitionKey = 'parcel' | 'depot' | 'none'
export type GroupMode = 'group' | 'share'
export type DataTeam = 'none' | 'live' | 'late'
export type Poison = 'off' | 'retry' | 'dlq'

export interface Scan {
  seq: number
  parcel: string
  /** 1-based scan number within the parcel. */
  step: number
  depot: string
}

const PARCELS = ['P-4711', 'P-4712', 'P-4713'] as const
const DEPOTS = ['ZRH', 'BRN', 'BSL'] as const

const ROUTES: Record<string, string[]> = {
  'P-4711': ['BRN', 'ZRH', 'ZRH', 'BSL'],
  'P-4712': ['BSL', 'ZRH', 'ZRH', 'BRN'],
  'P-4713': ['ZRH', 'ZRH', 'BRN', 'BRN'],
}

const PUBLISH_ORDER: [string, number][] = [
  ['P-4711', 1],
  ['P-4712', 1],
  ['P-4711', 2],
  ['P-4713', 1],
  ['P-4712', 2],
  ['P-4711', 3],
  ['P-4713', 2],
  ['P-4712', 3],
  ['P-4711', 4],
  ['P-4713', 3],
  ['P-4712', 4],
  ['P-4713', 4],
]

export const SCANS: Scan[] = PUBLISH_ORDER.map(([parcel, step], seq) => ({
  seq,
  parcel,
  step,
  depot: ROUTES[parcel][step - 1],
}))

/** The scan from buggy scanner firmware that the notification service cannot process. */
export const POISON_SEQ = 4

export interface ChannelConfig {
  channel: ChannelKind
  /** Notification service instances: group members, competing workers or subscribers. */
  consumers: number
  /** Log only. */
  partitions: number
  /** Log only. */
  key: PartitionKey
  /** Log only: classic consumer group or Kafka share group. */
  groupMode: GroupMode
  /** A second reader, the data team: none, reading alongside the scans, or joining after all scans. */
  dataTeam: DataTeam
  poison: Poison
}

/**
 * 'lost': pub/sub without storage dropped it after the failure; nothing redelivers it.
 * 'archived': a share group gave up after its delivery count limit; the record stays in the log but the group skips it.
 */
export type DeliveryStatus = 'ok' | 'blocked' | 'failing' | 'dead-lettered' | 'lost' | 'archived'

export interface Delivery {
  seq: number
  /** Processing slot: deliveries with a lower slot finish first. */
  slot: number
  status: DeliveryStatus
  partition?: number
  offset?: number
}

export interface Lane {
  id: string
  label: string
  role: 'notifications' | 'data-team' | 'dlq'
  /** Log consumer groups: the partitions this member owns. */
  partitions: number[]
  deliveries: Delivery[]
  note?: string
}

export interface PartitionLog {
  index: number
  entries: { seq: number; offset: number }[]
}

export interface ChannelResult {
  partitions: PartitionLog[]
  lanes: Lane[]
  /**
   * Parcels whose order is not guaranteed: on a log consumer group, scans spread over several
   * partitions; on competing consumers, scans split over several instances. Never on pub/sub.
   */
  unorderedParcels: string[]
  /** Lane ids of notification instances that received nothing. */
  idle: string[]
  verdict: string[]
}

export type PresetId = 'normal' | 'late' | 'depot' | 'poison'

export const PRESETS: { id: PresetId; label: string; config: ChannelConfig }[] = [
  {
    id: 'normal',
    label: 'Log keyed by parcel',
    config: {
      channel: 'log',
      consumers: 2,
      partitions: 3,
      key: 'parcel',
      groupMode: 'group',
      dataTeam: 'live',
      poison: 'off',
    },
  },
  {
    id: 'late',
    label: 'Data team joins a day late',
    config: {
      channel: 'queue',
      consumers: 2,
      partitions: 3,
      key: 'parcel',
      groupMode: 'group',
      dataTeam: 'late',
      poison: 'off',
    },
  },
  {
    id: 'depot',
    label: 'Keyed by depot',
    config: {
      channel: 'log',
      consumers: 3,
      partitions: 3,
      key: 'depot',
      groupMode: 'group',
      dataTeam: 'none',
      poison: 'off',
    },
  },
  {
    id: 'poison',
    label: 'Poison scan',
    config: {
      channel: 'log',
      consumers: 2,
      partitions: 3,
      key: 'parcel',
      groupMode: 'group',
      dataTeam: 'none',
      poison: 'retry',
    },
  },
]

export const presetLabel = (id: PresetId | undefined) => PRESETS.find((p) => p.id === id)?.label

/** Fixed stand-in for a hash: the key's position in a known list, modulo the partition count. */
export function partitionOf(scan: Scan, key: PartitionKey, partitions: number): number {
  if (key === 'parcel') return PARCELS.indexOf(scan.parcel as (typeof PARCELS)[number]) % partitions
  if (key === 'depot') return DEPOTS.indexOf(scan.depot as (typeof DEPOTS)[number]) % partitions
  return scan.seq % partitions
}

/** The record key the producer sets: the parcel id, the depot id, or no key. */
export function keyOf(scan: Scan, key: PartitionKey): string | null {
  if (key === 'parcel') return scan.parcel
  if (key === 'depot') return scan.depot
  return null
}

/** A partition counts as hot when it holds at least this many times the records of the quietest non-empty one. */
const HOT_PARTITION_RATIO = 2

/** group.share.delivery.count.limit default (KIP-932). */
const SHARE_GROUP_DELIVERY_LIMIT = 5

function buildPartitions(config: ChannelConfig): PartitionLog[] {
  const logs: PartitionLog[] = Array.from({ length: config.partitions }, (_, index) => ({ index, entries: [] }))
  for (const scan of SCANS) {
    const log = logs[partitionOf(scan, config.key, config.partitions)]
    log.entries.push({ seq: scan.seq, offset: log.entries.length })
  }
  return logs
}

function locate(partitions: PartitionLog[], seq: number) {
  for (const p of partitions) {
    const entry = p.entries.find((e) => e.seq === seq)
    if (entry) return { partition: p.index, offset: entry.offset }
  }
  return {}
}

/** Applies the poison policy to one lane's deliveries, in slot order. */
function applyPoison(deliveries: Delivery[], poison: Poison, blocksLane: boolean): Delivery[] {
  if (poison === 'off') return deliveries
  let blocked = false
  return deliveries.map((d) => {
    if (blocked) return { ...d, status: 'blocked' }
    if (d.seq !== POISON_SEQ) return d
    if (poison === 'dlq') return { ...d, status: 'dead-lettered' }
    if (blocksLane) blocked = true
    return { ...d, status: 'failing' }
  })
}

/** Competing consumers take scans round robin with prefetch 1: scan i goes to worker i % workers. */
function competingWorkers(config: ChannelConfig): number {
  return config.channel === 'queue' && config.dataTeam === 'live' ? config.consumers + 1 : config.consumers
}

function notificationLanes(config: ChannelConfig, partitions: PartitionLog[]): Lane[] {
  const n = config.consumers
  const lanes: Lane[] = Array.from({ length: n }, (_, i) => ({
    id: `n${i + 1}`,
    label: `notifications-${i + 1}`,
    role: 'notifications',
    partitions: [],
    deliveries: [],
  }))

  if (config.channel === 'log' && config.groupMode === 'group') {
    for (const p of partitions) lanes[p.index % n].partitions.push(p.index)
    for (const lane of lanes) {
      const owned = SCANS.filter((s) => lane.partitions.includes(partitionOf(s, config.key, config.partitions)))
      lane.deliveries = applyPoison(
        owned.map((s, slot) => ({ seq: s.seq, slot, status: 'ok', ...locate(partitions, s.seq) })),
        config.poison,
        true,
      )
    }
    return lanes
  }

  if (config.channel === 'pubsub') {
    for (const lane of lanes) {
      lane.deliveries = SCANS.map((s, slot) => ({ seq: s.seq, slot, status: 'ok' }))
      if (config.poison !== 'off') {
        lane.deliveries = lane.deliveries.map((d) => (d.seq === POISON_SEQ ? { ...d, status: 'lost' } : d))
      }
    }
    return lanes
  }

  // Competing consumers: a queue, or a Kafka share group on the log.
  const workers = competingWorkers(config)
  SCANS.forEach((s, i) => {
    const w = i % workers
    if (w >= n) return
    lanes[w].deliveries.push({
      seq: s.seq,
      slot: Math.floor(i / workers),
      status: 'ok',
      ...(config.channel === 'log' ? locate(partitions, s.seq) : {}),
    })
  })
  // A share group can neither retry forever nor dead-letter: it redelivers up to its limit, then archives the record.
  if (config.channel === 'log') {
    if (config.poison === 'off') return lanes
    return lanes.map((lane) => ({
      ...lane,
      deliveries: lane.deliveries.map((d) => (d.seq === POISON_SEQ ? { ...d, status: 'archived' } : d)),
    }))
  }
  for (const lane of lanes) lane.deliveries = applyPoison(lane.deliveries, config.poison, false)
  return lanes
}

function dataTeamLane(config: ChannelConfig, partitions: PartitionLog[]): Lane | null {
  if (config.dataTeam === 'none') return null
  const lane: Lane = { id: 'data', label: 'data-team', role: 'data-team', partitions: [], deliveries: [] }
  const late = config.dataTeam === 'late'
  if (config.channel === 'log') {
    lane.partitions = partitions.map((p) => p.index)
    lane.deliveries = SCANS.map((s, slot) => ({ seq: s.seq, slot, status: 'ok', ...locate(partitions, s.seq) }))
    lane.note = late
      ? `Own consumer group, set to start from the earliest offset (the default is latest). The scans are still within retention, so it reads all ${SCANS.length}.`
      : 'Own consumer group with its own offsets: it reads every scan, independent of notifications.'
    return lane
  }
  if (config.channel === 'queue') {
    if (late) {
      lane.note =
        'Joined after the workers acknowledged every scan. A queue deletes on ack, so nothing is left to read.'
      return lane
    }
    const workers = competingWorkers(config)
    lane.deliveries = SCANS.flatMap((s, i) =>
      i % workers === config.consumers ? [{ seq: s.seq, slot: Math.floor(i / workers), status: 'ok' as const }] : [],
    )
    lane.note = 'Reads the same queue, so it competes with the workers: it takes some scans away from notifications.'
    return lane
  }
  if (late) {
    lane.note = 'Subscribed after the scans were published. Pub/sub without storage keeps nothing for late subscribers.'
    return lane
  }
  lane.deliveries = SCANS.map((s, slot) => ({ seq: s.seq, slot, status: 'ok' }))
  lane.note = 'Its own subscription gets a copy of every scan while it is connected.'
  return lane
}

/** See ChannelResult.unorderedParcels. */
function findUnorderedParcels(config: ChannelConfig, lanes: Lane[]): string[] {
  if (config.channel === 'pubsub') return []
  const owners = new Map<string, Set<string | number>>()
  const own = (parcel: string, owner: string | number) =>
    owners.set(parcel, new Set([...(owners.get(parcel) ?? []), owner]))
  if (config.channel === 'log' && config.groupMode === 'group') {
    for (const s of SCANS) own(s.parcel, partitionOf(s, config.key, config.partitions))
  } else {
    for (const lane of lanes.filter((l) => l.role === 'notifications')) {
      for (const d of lane.deliveries) own(SCANS[d.seq].parcel, lane.id)
    }
  }
  return [...owners]
    .filter(([, set]) => set.size > 1)
    .map(([parcel]) => parcel)
    .sort()
}

/** A notification instance that received nothing. */
const isIdle = (l: Lane) => l.role === 'notifications' && l.deliveries.length === 0

function distinctKeys(config: ChannelConfig): number {
  return new Set(SCANS.map((s) => keyOf(s, config.key) ?? `seq-${s.seq}`)).size
}

function idleNote(config: ChannelConfig, lane: Lane): string {
  if (lane.partitions.length === 0) {
    return 'A consumer group gives each partition to one member, so members beyond the partition count get nothing.'
  }
  return `It owns ${lane.partitions.map((p) => `scans-${p}`).join(', ')}, but the key has only ${distinctKeys(config)} distinct values, so no record lands there.`
}

export function simulate(config: ChannelConfig): ChannelResult {
  const partitions = config.channel === 'log' ? buildPartitions(config) : []
  const notifications = notificationLanes(config, partitions)
  const data = dataTeamLane(config, partitions)
  const deadLettered = notifications.flatMap((l) => l.deliveries).find((d) => d.status === 'dead-lettered')
  const dlq: Lane | null =
    deadLettered && config.channel !== 'pubsub'
      ? {
          id: 'dlq',
          label: config.channel === 'log' ? 'scans.DLT' : 'scans-dlq',
          role: 'dlq',
          partitions: [],
          deliveries: [
            {
              seq: POISON_SEQ,
              slot: deadLettered.slot + 1,
              status: 'dead-lettered',
              ...(config.channel === 'log' ? { partition: 0, offset: 0 } : {}),
            },
          ],
        }
      : null
  const lanes = [
    ...notifications.map((l) => (isIdle(l) ? { ...l, note: idleNote(config, l) } : l)),
    ...(data ? [data] : []),
    ...(dlq ? [dlq] : []),
  ]
  const idle = lanes.filter(isIdle).map((l) => l.id)
  const unorderedParcels = findUnorderedParcels(config, lanes)
  return {
    partitions,
    lanes,
    unorderedParcels,
    idle,
    verdict: verdictFor(config, partitions, lanes, unorderedParcels),
  }
}

/** True when a delivered notification scan should carry the "order not guaranteed" mark. */
export function showsOrderWarning(result: ChannelResult, lane: Lane, d: Delivery) {
  return d.status === 'ok' && lane.role === 'notifications' && result.unorderedParcels.includes(SCANS[d.seq].parcel)
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

function idleLines(config: ChannelConfig, lanes: Lane[]): string[] {
  const idle = lanes.filter(isIdle)
  const beyond = idle.filter((l) => l.partitions.length === 0)
  const empty = idle.filter((l) => l.partitions.length > 0)
  return [
    beyond.length > 0
      ? `${plural(beyond.length, 'notification instance')} idle: a consumer group gives each partition to one member, so members beyond the partition count get nothing.`
      : null,
    empty.length > 0
      ? `${plural(empty.length, 'notification instance')} idle although each owns a partition: the key has only ${distinctKeys(config)} distinct values, so some partitions stay empty.`
      : null,
  ].filter((l): l is string => l !== null)
}

function hotPartitionLine(config: ChannelConfig, partitions: PartitionLog[]): string | null {
  if (config.groupMode !== 'group') return null
  const filled = partitions.filter((p) => p.entries.length > 0)
  if (filled.length < 2) return null
  const busiest = filled.reduce((a, b) => (b.entries.length > a.entries.length ? b : a))
  const quietest = Math.min(...filled.map((p) => p.entries.length))
  if (busiest.entries.length < HOT_PARTITION_RATIO * quietest) return null
  const keys = [...new Set(busiest.entries.map((e) => keyOf(SCANS[e.seq], config.key)))]
  const share = `Partition ${busiest.index} holds ${busiest.entries.length} of ${SCANS.length} scans`
  return keys.length === 1
    ? `${share}: key ${keys[0]} has more records than the others, so its partition is hot.`
    : `${share}: keys ${keys.join(' and ')} land in the same partition, so it carries more than its share.`
}

function orderLine(config: ChannelConfig, unorderedParcels: string[]): string | null {
  const groupOnLog = config.channel === 'log' && config.groupMode === 'group'
  if (unorderedParcels.length > 0) {
    return groupOnLog
      ? `Scans of ${unorderedParcels.join(', ')} are spread over more than one partition. A log keeps order only within a partition, so their order is not guaranteed.`
      : `Scans of ${unorderedParcels.join(', ')} go to more than one instance, so their order depends on timing and is not guaranteed.`
  }
  if (groupOnLog && config.poison === 'off')
    return 'Every parcel stays in one partition, so its scans are handled in order.'
  return null
}

function poisonLine(config: ChannelConfig, lanes: Lane[]): string | null {
  if (config.poison === 'off') return null
  const notified = lanes.filter((l) => l.role === 'notifications').flatMap((l) => l.deliveries)
  const blocked = notified.filter((d) => d.status === 'blocked').length
  const reachedNotifications = notified.some((d) => d.seq === POISON_SEQ)
  if (config.channel === 'pubsub') {
    return config.poison === 'retry'
      ? 'Pub/sub without storage does not redeliver: the failed scan is simply gone (at-most-once).'
      : 'Pub/sub without storage has no redelivery to count, so there is nothing to dead-letter: the failed scan is gone.'
  }
  if (!reachedNotifications) {
    return 'The poison scan went to the data team only because it competes for the same queue; the notification instances never saw it.'
  }
  const shareGroup = config.channel === 'log' && config.groupMode === 'share'
  if (shareGroup) {
    const redeliveryRule = `A share group redelivers the poison scan up to its delivery count limit (${SHARE_GROUP_DELIVERY_LIMIT} by default), then archives it; the other scans carry on.`
    return config.poison === 'dlq'
      ? `${redeliveryRule} It has no dead-letter topic: to keep the scan, the application must copy it to one itself.`
      : `It cannot retry forever. ${redeliveryRule}`
  }
  if (config.poison === 'dlq') {
    const where =
      config.channel === 'log'
        ? 'a dead-letter topic (on Kafka an application convention, not a broker feature)'
        : 'the dead-letter queue'
    return `The poison scan moved to ${where}; the rest carry on, but its parcel now misses one scan in order.`
  }
  if (blocked > 0) {
    return `The poison scan is retried forever and blocks ${plural(blocked, 'scan')} queued behind it on that instance.`
  }
  return 'The poison scan is redelivered again and again while the other scans carry on.'
}

function stolenLine(config: ChannelConfig, lanes: Lane[]): string | null {
  if (config.channel !== 'queue' || config.dataTeam !== 'live') return null
  const taken = lanes.find((l) => l.role === 'data-team')?.deliveries.length ?? 0
  return `The data team reads the same queue, so ${taken} of ${SCANS.length} scans never reach notifications.`
}

function verdictFor(
  config: ChannelConfig,
  partitions: PartitionLog[],
  lanes: Lane[],
  unorderedParcels: string[],
): string[] {
  const fanOut =
    config.channel === 'pubsub' && config.consumers > 1
      ? `Every notification instance received every scan: each customer gets ${config.consumers} SMS per scan. Instances of one service need a queue group or a queue, not separate subscriptions.`
      : null
  return [
    fanOut,
    ...idleLines(config, lanes),
    hotPartitionLine(config, partitions),
    stolenLine(config, lanes),
    orderLine(config, unorderedParcels),
    poisonLine(config, lanes),
  ].filter((l): l is string => l !== null)
}
