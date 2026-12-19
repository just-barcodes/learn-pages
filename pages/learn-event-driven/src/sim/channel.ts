// Interaction A (scan channel). Twelve scans of three parcels go through one
// channel; the model works out which consumer receives which scan, in which order, and what
// breaks. Time is counted in processing slots, not milliseconds; SIMPLIFIES tells the reader
// what else it simplifies.

/** Shown under the scan channel: where the model departs from real brokers. */
export const SIMPLIFIES =
  'Instances run at the same speed, partitions come from a fixed key table instead of a hash, scans without a key go to partitions one at a time rather than a batch at a time, the queue hands out scans round-robin and redelivers like SQS (the board does not show redelivery to a reader that joins late), and pub/sub here keeps nothing (like Core NATS or Redis Pub/Sub; Google Pub/Sub and JetStream store messages).'

export type ChannelKind = 'log' | 'queue' | 'pubsub'
export type PartitionKey = 'parcel' | 'depot' | 'none'
export type GroupMode = 'group' | 'share'
export type DataTeam = 'none' | 'live' | 'late'
export type Poison = 'off' | 'retry' | 'dlq'

export interface Scan {
  seq: number
  parcel: string
  /** 1-based scan number within the parcel. */
  scanNumber: number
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

export const SCANS: readonly Scan[] = PUBLISH_ORDER.map(([parcel, scanNumber], seq) => ({
  seq,
  parcel,
  scanNumber,
  depot: ROUTES[parcel][scanNumber - 1],
}))

/** A scan by its publish position; `seq` is the scan's index in SCANS. */
export const scanOf = (seq: number): Scan => SCANS[seq]

/** The scan from buggy scanner firmware that the notification service cannot process. */
export const POISON_SEQ = 4

export interface ChannelConfig {
  channel: ChannelKind
  /** Notification service instances: group members, competing workers or subscribers. */
  consumerCount: number
  /** Log only. */
  partitionCount: number
  /** Log only: which field of the scan is the record key. */
  keyBy: PartitionKey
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
  ownedPartitions: number[]
  deliveries: Delivery[]
  note?: string
}

export interface PartitionLog {
  index: number
  entries: { seq: number; offset: number }[]
}

export interface ChannelResult {
  partitionLogs: PartitionLog[]
  lanes: Lane[]
  /**
   * Parcels whose order is not guaranteed: on a log consumer group, scans spread over several
   * partitions; on competing consumers, scans split over several instances. Never on pub/sub.
   */
  unorderedParcels: string[]
  /** Lane ids of notification instances that received nothing. */
  idleLaneIds: string[]
  /** The consequences in words, one sentence or two per line. */
  verdictLines: string[]
}

export type ChannelPresetId = 'normal' | 'late' | 'depot' | 'poison'

export const CHANNEL_PRESETS: { id: ChannelPresetId; label: string; config: ChannelConfig }[] = [
  {
    id: 'normal',
    label: 'Log keyed by parcel',
    config: {
      channel: 'log',
      consumerCount: 2,
      partitionCount: 3,
      keyBy: 'parcel',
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
      consumerCount: 2,
      partitionCount: 3,
      keyBy: 'parcel',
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
      consumerCount: 3,
      partitionCount: 3,
      keyBy: 'depot',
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
      consumerCount: 2,
      partitionCount: 3,
      keyBy: 'parcel',
      groupMode: 'group',
      dataTeam: 'none',
      poison: 'retry',
    },
  },
]

export const channelPresetLabel = (id: ChannelPresetId | undefined) => CHANNEL_PRESETS.find((p) => p.id === id)?.label

/** Fixed stand-in for a hash: the key's position in a known list, modulo the partition count. */
export function partitionOf(scan: Scan, keyBy: PartitionKey, partitionCount: number): number {
  if (keyBy === 'parcel') return PARCELS.indexOf(scan.parcel as (typeof PARCELS)[number]) % partitionCount
  if (keyBy === 'depot') return DEPOTS.indexOf(scan.depot as (typeof DEPOTS)[number]) % partitionCount
  return scan.seq % partitionCount
}

/** The record key the producer sets: the parcel id, the depot, or no key. */
export function keyOf(scan: Scan, keyBy: PartitionKey): string | null {
  if (keyBy === 'parcel') return scan.parcel
  if (keyBy === 'depot') return scan.depot
  return null
}

/** A classic consumer group on the log: each partition goes to one member. */
const isConsumerGroup = (c: ChannelConfig) => c.channel === 'log' && c.groupMode === 'group'
/** A Kafka share group on the log: members compete for records, like workers on a queue. */
const isShareGroup = (c: ChannelConfig) => c.channel === 'log' && c.groupMode === 'share'

const partitionOfScan = (scan: Scan, config: ChannelConfig) => partitionOf(scan, config.keyBy, config.partitionCount)

/** A partition counts as hot when it holds at least this many times the records of the quietest non-empty one. */
const HOT_PARTITION_RATIO = 2

/** Default delivery attempt limit of a share group (KIP-932). */
const SHARE_GROUP_DELIVERY_LIMIT = 5

function buildPartitions(config: ChannelConfig): PartitionLog[] {
  return Array.from({ length: config.partitionCount }, (_, index) => ({
    index,
    entries: SCANS.filter((s) => partitionOfScan(s, config) === index).map((s, offset) => ({ seq: s.seq, offset })),
  }))
}

function locate(partitionLogs: PartitionLog[], seq: number) {
  for (const p of partitionLogs) {
    const entry = p.entries.find((e) => e.seq === seq)
    if (entry) return { partition: p.index, offset: entry.offset }
  }
  return {}
}

/** Applies the poison policy to one lane's deliveries, in slot order. */
function applyPoison(deliveries: Delivery[], poison: Poison, blocksLane: boolean): Delivery[] {
  if (poison === 'off') return deliveries
  const poisonAt = deliveries.findIndex((d) => d.seq === POISON_SEQ)
  const blocksLater = blocksLane && poison === 'retry' && poisonAt >= 0
  return deliveries.map((d, i) => {
    if (i === poisonAt) return { ...d, status: poison === 'dlq' ? 'dead-lettered' : 'failing' }
    if (blocksLater && i > poisonAt) return { ...d, status: 'blocked' }
    return d
  })
}

/** Competing consumers take scans round-robin with prefetch 1: scan i goes to worker i % workerCount. */
function workerCount(config: ChannelConfig): number {
  return config.channel === 'queue' && config.dataTeam === 'live' ? config.consumerCount + 1 : config.consumerCount
}

const notificationLane = (i: number, ownedPartitions: number[], deliveries: Delivery[]): Lane => ({
  id: `n${i + 1}`,
  label: `notifications-${i + 1}`,
  role: 'notifications',
  ownedPartitions,
  deliveries,
})

function notificationLanes(config: ChannelConfig, partitionLogs: PartitionLog[]): Lane[] {
  const laneIndexes = Array.from({ length: config.consumerCount }, (_, i) => i)

  if (isConsumerGroup(config)) {
    return laneIndexes.map((i) => {
      const owned = partitionLogs.filter((p) => p.index % config.consumerCount === i).map((p) => p.index)
      const scans = SCANS.filter((s) => owned.includes(partitionOfScan(s, config)))
      const deliveries = scans.map((s, slot): Delivery => ({
        seq: s.seq,
        slot,
        status: 'ok',
        ...locate(partitionLogs, s.seq),
      }))
      return notificationLane(i, owned, applyPoison(deliveries, config.poison, true))
    })
  }

  if (config.channel === 'pubsub') {
    // Without storage nothing redelivers a scan that failed: it is lost.
    const lostOnFailure = (seq: number) => config.poison !== 'off' && seq === POISON_SEQ
    return laneIndexes.map((i) =>
      notificationLane(
        i,
        [],
        SCANS.map((s, slot) => ({ seq: s.seq, slot, status: lostOnFailure(s.seq) ? 'lost' : 'ok' })),
      ),
    )
  }

  // Competing consumers: a queue, or a Kafka share group on the log.
  const workers = workerCount(config)
  return laneIndexes.map((worker) => {
    const taken = roundRobinDeliveries(workers, worker).map((d): Delivery =>
      config.channel === 'log' ? { ...d, ...locate(partitionLogs, d.seq) } : d,
    )
    // A share group can neither retry forever nor dead-letter: it redelivers up to its limit, then archives the record.
    const deliveries = isShareGroup(config)
      ? taken.map((d): Delivery => (config.poison !== 'off' && d.seq === POISON_SEQ ? { ...d, status: 'archived' } : d))
      : applyPoison(taken, config.poison, false)
    return notificationLane(worker, [], deliveries)
  })
}

/** The scans one of `workers` competing consumers takes when they are handed out in turn. */
function roundRobinDeliveries(workers: number, worker: number): Delivery[] {
  return SCANS.flatMap((s, i): Delivery[] =>
    i % workers === worker ? [{ seq: s.seq, slot: Math.floor(i / workers), status: 'ok' }] : [],
  )
}

function dataTeamLane(config: ChannelConfig, partitionLogs: PartitionLog[]): Lane | null {
  if (config.dataTeam === 'none') return null
  const lane = (note: string, deliveries: Delivery[] = [], ownedPartitions: number[] = []): Lane => ({
    id: 'data',
    label: 'data-team',
    role: 'data-team',
    ownedPartitions,
    deliveries,
    note,
  })
  const isLate = config.dataTeam === 'late'
  if (config.channel === 'log') {
    return lane(
      isLate
        ? `Own consumer group, set to start from the earliest offset (the default is latest). The scans are still within retention, so it reads all ${SCANS.length}.`
        : 'Own consumer group with its own offsets: it reads every scan, independent of notifications.',
      SCANS.map((s, slot) => ({ seq: s.seq, slot, status: 'ok', ...locate(partitionLogs, s.seq) })),
      partitionLogs.map((p) => p.index),
    )
  }
  if (config.channel === 'queue') {
    if (isLate) {
      const lateQueueNotes: Record<Poison, string> = {
        off: 'Joined after the workers acknowledged every scan. A queue deletes on ack, so nothing is left to read.',
        retry:
          'Joined after the workers acknowledged every scan but the poison one. A queue deletes on ack, so those scans are gone. The poison scan becomes visible again after each failed attempt, so this reader may receive it next; the board does not show that redelivery.',
        dlq: 'Joined after the workers acknowledged every scan but the poison one, which moved to the dead-letter queue. A queue deletes on ack, so nothing is left to read here.',
      }
      return lane(lateQueueNotes[config.poison])
    }
    const workers = workerCount(config)
    return lane(
      'Reads the same queue, so it competes with the workers: it takes some scans away from notifications.',
      roundRobinDeliveries(workers, config.consumerCount),
    )
  }
  if (isLate) {
    return lane(
      'Subscribed after the scans were published. Pub/sub without storage keeps nothing for late subscribers.',
    )
  }
  return lane(
    'Its own subscription gets a copy of every scan while it is connected.',
    SCANS.map((s, slot) => ({ seq: s.seq, slot, status: 'ok' })),
  )
}

/** See ChannelResult.unorderedParcels. */
function findUnorderedParcels(config: ChannelConfig, lanes: Lane[]): string[] {
  if (config.channel === 'pubsub') return []
  // Each pair is a parcel and one place its scans went: a partition, or a notification instance.
  const placements: [string, string | number][] = isConsumerGroup(config)
    ? SCANS.map((s) => [s.parcel, partitionOfScan(s, config)])
    : lanes
        .filter((l) => l.role === 'notifications')
        .flatMap((l) => l.deliveries.map((d): [string, string] => [scanOf(d.seq).parcel, l.id]))
  const parcels = [...new Set(placements.map(([parcel]) => parcel))]
  const placesOf = (parcel: string) => new Set(placements.filter(([p]) => p === parcel).map(([, place]) => place))
  return parcels.filter((parcel) => placesOf(parcel).size > 1).sort()
}

/** A notification instance that received nothing. */
const isIdle = (l: Lane) => l.role === 'notifications' && l.deliveries.length === 0

function distinctKeyCount(config: ChannelConfig): number {
  return new Set(SCANS.map((s) => keyOf(s, config.keyBy) ?? `seq-${s.seq}`)).size
}

function idleNote(config: ChannelConfig, lane: Lane): string {
  if (lane.ownedPartitions.length === 0) {
    return 'A consumer group gives each partition to one member, so members beyond the partition count get nothing.'
  }
  return `It owns ${lane.ownedPartitions.map((p) => `scans-${p}`).join(', ')}, but the key has only ${distinctKeyCount(config)} distinct values, so no record lands there.`
}

export function simulateChannel(config: ChannelConfig): ChannelResult {
  const partitionLogs = config.channel === 'log' ? buildPartitions(config) : []
  const notifications = notificationLanes(config, partitionLogs)
  const data = dataTeamLane(config, partitionLogs)
  const deadLettered = notifications.flatMap((l) => l.deliveries).find((d) => d.status === 'dead-lettered')
  const dlq: Lane | null =
    deadLettered && config.channel !== 'pubsub'
      ? {
          id: 'dlq',
          label: config.channel === 'log' ? 'scans.DLT' : 'scans-dlq',
          role: 'dlq',
          ownedPartitions: [],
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
  const unorderedParcels = findUnorderedParcels(config, lanes)
  return {
    partitionLogs,
    lanes,
    unorderedParcels,
    idleLaneIds: lanes.filter(isIdle).map((l) => l.id),
    verdictLines: verdictLinesFor(config, partitionLogs, lanes, unorderedParcels),
  }
}

/** True when a delivered notification scan should carry the "order not guaranteed" mark. */
export function showsOrderWarning(result: ChannelResult, lane: Lane, d: Delivery) {
  return d.status === 'ok' && lane.role === 'notifications' && result.unorderedParcels.includes(scanOf(d.seq).parcel)
}

export const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

const idleInstancesClause = (count: number) =>
  `${plural(count, 'notification instance')} ${count === 1 ? 'is' : 'are'} idle`

function idleLines(config: ChannelConfig, lanes: Lane[]): string[] {
  const idle = lanes.filter(isIdle)
  const beyond = idle.filter((l) => l.ownedPartitions.length === 0)
  const empty = idle.filter((l) => l.ownedPartitions.length > 0)
  const isSingleEmptyOwner = empty.length === 1
  return [
    beyond.length > 0
      ? `${idleInstancesClause(beyond.length)}: a consumer group gives each partition to one member, so members beyond the partition count get nothing.`
      : null,
    empty.length > 0
      ? `${idleInstancesClause(empty.length)} even though ${isSingleEmptyOwner ? 'it owns' : 'each owns'} a partition: the key has only ${distinctKeyCount(config)} distinct values, so ${isSingleEmptyOwner ? 'its partition stays' : 'those partitions stay'} empty.`
      : null,
  ].filter((l): l is string => l !== null)
}

function hotPartitionLine(config: ChannelConfig, partitionLogs: PartitionLog[]): string | null {
  if (config.groupMode !== 'group') return null
  const filled = partitionLogs.filter((p) => p.entries.length > 0)
  if (filled.length < 2) return null
  const busiest = filled.reduce((a, b) => (b.entries.length > a.entries.length ? b : a))
  const quietestCount = Math.min(...filled.map((p) => p.entries.length))
  if (busiest.entries.length < HOT_PARTITION_RATIO * quietestCount) return null
  const keys = [...new Set(busiest.entries.map((e) => keyOf(scanOf(e.seq), config.keyBy)))]
  const partitionSummary = `Partition ${busiest.index} holds ${busiest.entries.length} of ${SCANS.length} scans`
  return keys.length === 1
    ? `${partitionSummary}: key ${keys[0]} has more records than the others, so its partition is hot.`
    : `${partitionSummary}: keys ${keys.join(' and ')} land in the same partition, so it carries more than its share.`
}

function orderLine(config: ChannelConfig, unorderedParcels: string[]): string | null {
  const isGroupOnLog = isConsumerGroup(config)
  if (unorderedParcels.length > 0) {
    return isGroupOnLog
      ? `Scans of ${unorderedParcels.join(', ')} are spread over more than one partition. A log keeps order only within a partition, so their order is not guaranteed.`
      : `Scans of ${unorderedParcels.join(', ')} go to more than one instance, so their order depends on timing and is not guaranteed.`
  }
  if (isGroupOnLog && config.poison === 'off')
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
    return 'The poison scan went to the data team instead, because the data team competes on the same queue; the notification instances never saw it.'
  }
  if (isShareGroup(config)) {
    const redeliveryRule = `redelivers the poison scan up to its delivery count limit (${SHARE_GROUP_DELIVERY_LIMIT} by default), then archives it; the other scans carry on.`
    return config.poison === 'dlq'
      ? `A share group ${redeliveryRule} It has no dead-letter topic: to keep the scan, the application must copy it to one itself.`
      : `A share group cannot retry forever: it ${redeliveryRule}`
  }
  if (config.poison === 'dlq') {
    const where =
      config.channel === 'log'
        ? 'a dead-letter topic (on Kafka an application convention, not a broker feature)'
        : 'the dead-letter queue'
    return `The poison scan moved to ${where}; the rest carry on, but its parcel now misses one scan in order.`
  }
  if (blocked > 0) {
    return `The poison scan is retried forever and blocks ${plural(blocked, 'scan')} waiting behind it on that instance.`
  }
  return 'The poison scan is redelivered again and again while the other scans carry on.'
}

function lateLine(config: ChannelConfig, lanes: Lane[]): string | null {
  if (config.dataTeam !== 'late') return null
  if (config.channel === 'log') {
    const read = lanes.find((l) => l.role === 'data-team')?.deliveries.length ?? 0
    return `The late data team reads ${read} of ${SCANS.length} scans: the log still holds them.`
  }
  if (config.channel === 'pubsub') return 'The late data team reads nothing: pub/sub without storage kept no scans.'
  const lateQueueLines: Record<Poison, string> = {
    off: 'The late data team reads nothing: the queue deleted each scan when it was acknowledged.',
    retry:
      'The late data team reads nothing yet: the queue deleted each acknowledged scan, and only the poison scan is still waiting.',
    dlq: 'The late data team reads nothing: the queue deleted each acknowledged scan, and the poison scan is in the dead-letter queue.',
  }
  return lateQueueLines[config.poison]
}

function stolenLine(config: ChannelConfig, lanes: Lane[]): string | null {
  if (config.channel !== 'queue' || config.dataTeam !== 'live') return null
  const taken = lanes.find((l) => l.role === 'data-team')?.deliveries.length ?? 0
  return `The data team reads the same queue, so ${taken} of ${SCANS.length} scans never reach notifications.`
}

function verdictLinesFor(
  config: ChannelConfig,
  partitionLogs: PartitionLog[],
  lanes: Lane[],
  unorderedParcels: string[],
): string[] {
  const fanOut =
    config.channel === 'pubsub' && config.consumerCount > 1
      ? `Every notification instance received every scan: each customer gets ${config.consumerCount} SMS per scan. Instances of one service need competing consumers (a queue, or a queue group in Core NATS), not separate subscriptions.`
      : null
  return [
    lateLine(config, lanes),
    fanOut,
    ...idleLines(config, lanes),
    hotPartitionLine(config, partitionLogs),
    stolenLine(config, lanes),
    orderLine(config, unorderedParcels),
    poisonLine(config, lanes),
  ].filter((l): l is string => l !== null)
}
