import { describe, expect, it } from 'vitest'
import {
  POISON_SEQ,
  CHANNEL_PRESETS,
  channelPresetLabel,
  SCANS,
  showsOrderWarning,
  simulateChannel,
  type ChannelConfig,
  type ChannelResult,
} from './channel'
import { headersFor } from './headers'

/** The hot-partition line, as channel.ts words it. */
const HOT_PARTITION = /Partition \d+ holds \d+ of \d+ scans/

/** Every field explicit, so a preset change cannot silently change what a test checks. */
const config = (overrides: Partial<ChannelConfig> = {}): ChannelConfig => ({
  channel: 'log',
  consumerCount: 2,
  partitionCount: 3,
  keyBy: 'parcel',
  groupMode: 'group',
  dataTeam: 'none',
  poison: 'off',
  ...overrides,
})

const laneOf = (result: ChannelResult, id: string) => {
  const lane = result.lanes.find((l) => l.id === id)
  if (!lane) throw new Error(`no lane ${id}; lanes are ${result.lanes.map((l) => l.id).join(', ')}`)
  return lane
}
/** The notification delivery of one scan; throws a descriptive error when it is missing. */
const notificationOf = (result: ChannelResult, seq: number) => {
  const delivery = notifications(result).find((d) => d.seq === seq)
  if (!delivery) throw new Error(`scan ${seq} reached no notification instance`)
  return delivery
}
const notifications = (result: ChannelResult) =>
  result.lanes.filter((l) => l.role === 'notifications').flatMap((l) => l.deliveries)
const statusOf = (result: ChannelResult) => notifications(result).map((d) => [d.seq, d.status])

describe('scan channel model', () => {
  it('has twelve scans, four per parcel, in step order per parcel', () => {
    expect(SCANS).toHaveLength(12)
    const steps = (parcel: string) => SCANS.filter((s) => s.parcel === parcel).map((s) => s.scanNumber)
    expect({ a: steps('P-4711'), b: steps('P-4712'), c: steps('P-4713') }).toEqual({
      a: [1, 2, 3, 4],
      b: [1, 2, 3, 4],
      c: [1, 2, 3, 4],
    })
  })

  it('keeps every parcel in order on a log keyed by parcel', () => {
    const result = simulateChannel(config())
    expect(result.unorderedParcels).toEqual([])
    expect(result.verdictLines).toContain('Every parcel stays in one partition, so its scans are handled in order.')
  })

  it('delivers each scan once to the notification group on a log', () => {
    expect(
      notifications(simulateChannel(config()))
        .map((d) => d.seq)
        .sort((a, b) => a - b),
    ).toEqual(SCANS.map((s) => s.seq))
  })

  it('leaves members beyond the partition count idle and says why', () => {
    const result = simulateChannel(config({ consumerCount: 4, partitionCount: 3 }))
    expect(result.idleLaneIds).toEqual(['n4'])
    expect(result.verdictLines.join(' ')).toContain('1 notification instance is idle: a consumer group')
    expect(laneOf(result, 'n4').note).toContain('members beyond the partition count get nothing')
  })

  it('names too few keys, not too few partitions, when an owned partition stays empty', () => {
    const result = simulateChannel(config({ consumerCount: 4, partitionCount: 4 }))
    expect(result.idleLaneIds).toEqual(['n4'])
    const verdict = result.verdictLines.join(' ')
    expect(verdict).toContain('1 notification instance is idle even though it owns a partition')
    expect(verdict).toContain('the key has only 3 distinct values')
    expect(result.verdictLines.join(' ')).not.toContain('beyond the partition count')
    expect(laneOf(result, 'n4').note).toMatch(/^It owns scans-\d+, but the key has only 3 distinct values/)
  })

  it('reports a hot key when one depot fills its partition', () => {
    const result = simulateChannel(config({ consumerCount: 3, keyBy: 'depot' }))
    const zrhScans = SCANS.filter((s) => s.depot === 'ZRH').length
    expect(result.verdictLines.join(' ')).toContain(`holds ${zrhScans} of 12 scans: key ZRH has more records`)
  })

  it('reports colliding keys, not a hot key, when two parcels share a partition', () => {
    const verdict = simulateChannel(config({ partitionCount: 2 })).verdictLines.join(' ')
    expect(verdict).toMatch(HOT_PARTITION)
    expect(verdict).toContain('keys P-4711 and P-4713 land in the same partition')
  })

  it.each([3, 4])('reports no hot partition when parcel keys spread evenly over %i partitions', (partitions) => {
    expect(simulateChannel(config({ partitionCount: partitions })).verdictLines.join(' ')).not.toMatch(HOT_PARTITION)
  })

  it('reports no hot partition for a share group, which does not assign partitions', () => {
    expect(simulateChannel(config({ groupMode: 'share', keyBy: 'depot' })).verdictLines.join(' ')).not.toMatch(
      HOT_PARTITION,
    )
  })

  it('loses parcel order on a log without a key, which spreads records round-robin', () => {
    expect(simulateChannel(config({ keyBy: 'none', partitionCount: 2 })).unorderedParcels).toEqual([
      'P-4711',
      'P-4712',
      'P-4713',
    ])
  })

  it('loses parcel order on a log keyed by depot, even with one instance', () => {
    const result = simulateChannel(config({ consumerCount: 1, keyBy: 'depot' }))
    expect(result.unorderedParcels).toEqual(['P-4711', 'P-4712', 'P-4713'])
    expect(result.verdictLines.join(' ')).toContain('A log keeps order only within a partition')
  })

  it('splits scans between competing workers on a queue, so parcel order is not guaranteed', () => {
    const result = simulateChannel(config({ channel: 'queue' }))
    expect([laneOf(result, 'n1').deliveries.length, laneOf(result, 'n2').deliveries.length]).toEqual([6, 6])
    expect(result.unorderedParcels).toEqual(['P-4711', 'P-4712', 'P-4713'])
  })

  it('splits scans in a share group the same way', () => {
    const result = simulateChannel(config({ groupMode: 'share', consumerCount: 4 }))
    expect(result.idleLaneIds).toEqual([])
    expect(notifications(result)).toHaveLength(12)
    expect(['n1', 'n2', 'n3', 'n4'].map((id) => laneOf(result, id).deliveries.length)).toEqual([3, 3, 3, 3])
    expect(result.unorderedParcels).toEqual(['P-4711', 'P-4712', 'P-4713'])
    expect(result.verdictLines.join(' ')).toContain('go to more than one instance')
  })

  it('gives a live data team on a log its own copy of every scan', () => {
    const result = simulateChannel(config({ dataTeam: 'live' }))
    expect({ data: laneOf(result, 'data').deliveries.length, notifications: notifications(result).length }).toEqual({
      data: 12,
      notifications: 12,
    })
  })

  it.each<[Partial<ChannelConfig>, string]>([
    [{ channel: 'log' }, 'The late data team reads 12 of 12 scans: the log still holds them.'],
    [{ channel: 'queue' }, 'The late data team reads nothing: the queue deleted each scan when it was acknowledged.'],
    [
      { channel: 'queue', poison: 'retry' },
      'The late data team reads nothing yet: the queue deleted each acknowledged scan, and only the poison scan is still waiting.',
    ],
    [
      { channel: 'queue', poison: 'dlq' },
      'The late data team reads nothing: the queue deleted each acknowledged scan, and the poison scan is in the dead-letter queue.',
    ],
    [{ channel: 'pubsub' }, 'The late data team reads nothing: pub/sub without storage kept no scans.'],
  ])('says in the verdict what a late data team got (%o)', (overrides, line) => {
    expect(simulateChannel(config({ ...overrides, dataTeam: 'late' })).verdictLines).toContain(line)
  })

  it('names the idle members in the plural when there are several', () => {
    expect(simulateChannel(config({ consumerCount: 4, partitionCount: 2 })).verdictLines.join(' ')).toContain(
      '2 notification instances are idle: a consumer group',
    )
  })

  it('names several idle owners of empty partitions in the plural', () => {
    const verdict = simulateChannel(config({ consumerCount: 6, partitionCount: 6, keyBy: 'parcel' })).verdictLines.join(
      ' ',
    )
    expect(verdict).toContain('3 notification instances are idle even though each owns a partition')
    expect(verdict).toContain('so those partitions stay empty')
  })

  it('gives a late data team everything on a log and nothing on a queue or pub/sub', () => {
    const data = (channel: ChannelConfig['channel']) =>
      laneOf(simulateChannel(config({ channel, dataTeam: 'late' })), 'data').deliveries.length
    expect({ log: data('log'), queue: data('queue'), pubsub: data('pubsub') }).toEqual({ log: 12, queue: 0, pubsub: 0 })
  })

  it('shows no delivery to a late data team on a queue, though the poison scan is still retried', () => {
    const lane = laneOf(simulateChannel(config({ channel: 'queue', dataTeam: 'late', poison: 'retry' })), 'data')
    expect(lane.deliveries).toEqual([])
    expect(lane.note).toContain('so those scans are gone')
  })

  it('says a retried poison scan on a queue is redelivered again and again', () => {
    expect(simulateChannel(config({ channel: 'queue', poison: 'retry' })).verdictLines.join(' ')).toContain(
      'redelivered again and again',
    )
  })

  it('says a dead-letter topic on Kafka is an application convention', () => {
    expect(simulateChannel(config({ poison: 'dlq' })).verdictLines.join(' ')).toContain(
      'on Kafka an application convention, not a broker feature',
    )
  })

  it('tells a late data team on a queue that the poison scan went to the dead-letter queue', () => {
    const lane = laneOf(simulateChannel(config({ channel: 'queue', dataTeam: 'late', poison: 'dlq' })), 'data')
    expect(lane.deliveries).toEqual([])
    expect(lane.note).toContain('moved to the dead-letter queue')
  })

  it('lets a live data team on the same queue take scans from the workers', () => {
    const result = simulateChannel(config({ channel: 'queue', dataTeam: 'live' }))
    expect({ data: laneOf(result, 'data').deliveries.length, notifications: notifications(result).length }).toEqual({
      data: 4,
      notifications: 8,
    })
    expect(result.verdictLines).toContain(
      'The data team reads the same queue, so 4 of 12 scans never reach notifications.',
    )
  })

  it('says the notification instances never saw a poison scan the data team took', () => {
    const result = simulateChannel(config({ channel: 'queue', dataTeam: 'live', consumerCount: 4, poison: 'retry' }))
    expect(laneOf(result, 'data').deliveries.map((d) => d.seq)).toContain(POISON_SEQ)
    expect(result.verdictLines.join(' ')).toContain('the notification instances never saw it')
  })

  it('copies every scan to every pub/sub subscriber and does not call that out of order', () => {
    const result = simulateChannel(config({ channel: 'pubsub', consumerCount: 3 }))
    expect(result.lanes.map((l) => l.deliveries.length)).toEqual([12, 12, 12])
    expect(result.unorderedParcels).toEqual([])
    expect(result.verdictLines.join(' ')).toContain('3 SMS per scan')
    expect(result.verdictLines.join(' ')).toContain('a queue group in Core NATS')
  })

  it('blocks the rest of the lane when a poison scan is retried forever on a log', () => {
    // P-4712 is keyed to partition 1, which the second of two instances owns; the poison scan is its second scan.
    const result = simulateChannel(config({ poison: 'retry' }))
    expect(laneOf(result, 'n2').deliveries.map((d) => [d.seq, d.status])).toEqual([
      [1, 'ok'],
      [POISON_SEQ, 'failing'],
      [7, 'blocked'],
      [10, 'blocked'],
    ])
    expect(result.verdictLines.join(' ')).toContain('blocks 2 scans')
  })

  it('moves the poison scan to a dead-letter topic after it was tried', () => {
    const result = simulateChannel(config({ poison: 'dlq' }))
    const dlq = laneOf(result, 'dlq')
    const original = notificationOf(result, POISON_SEQ)
    expect(dlq.label).toBe('scans.DLT')
    expect(dlq.deliveries.map((d) => [d.seq, d.partition, d.offset])).toEqual([[POISON_SEQ, 0, 0]])
    expect(dlq.deliveries[0].slot).toBe(original.slot + 1)
    expect(notifications(result).filter((d) => d.status === 'blocked')).toEqual([])
  })

  it('moves the poison scan to a dead-letter queue on a queue', () => {
    const result = simulateChannel(config({ channel: 'queue', poison: 'dlq' }))
    expect(laneOf(result, 'dlq').label).toBe('scans-dlq')
    expect(result.verdictLines.join(' ')).toContain('moved to the dead-letter queue')
  })

  it('retries the poison scan on a queue while every other scan succeeds', () => {
    const result = simulateChannel(config({ channel: 'queue', poison: 'retry' }))
    expect(statusOf(result).filter(([, status]) => status !== 'ok')).toEqual([[POISON_SEQ, 'failing']])
  })

  it('says pub/sub has nothing to dead-letter and the failed scan is lost', () => {
    const result = simulateChannel(config({ channel: 'pubsub', poison: 'dlq' }))
    expect(result.lanes.some((l) => l.role === 'dlq')).toBe(false)
    expect(statusOf(result).filter(([, status]) => status !== 'ok')).toEqual([
      [POISON_SEQ, 'lost'],
      [POISON_SEQ, 'lost'],
    ])
    expect(result.verdictLines.join(' ')).toContain('nothing to dead-letter')
  })

  it('does not redeliver on pub/sub when told to retry', () => {
    const result = simulateChannel(config({ channel: 'pubsub', poison: 'retry' }))
    expect(result.verdictLines.join(' ')).toContain('at-most-once')
  })

  it.each([
    ['retry', 'A share group cannot retry forever'],
    ['dlq', 'It has no dead-letter topic'],
  ] as const)('caps share-group redelivery with poison %s, blocking nothing', (poison, why) => {
    const result = simulateChannel(config({ groupMode: 'share', poison }))
    expect(result.verdictLines.join(' ')).toContain(why)
    expect(result.lanes.some((l) => l.role === 'dlq')).toBe(false)
    expect(statusOf(result).filter(([, status]) => status !== 'ok')).toEqual([[POISON_SEQ, 'archived']])
    expect(result.verdictLines.join(' ')).toContain('delivery count limit (5 by default), then archives it')
  })

  const combinations = (['log', 'queue', 'pubsub'] as const).flatMap((channel) =>
    (['parcel', 'depot', 'none'] as const).flatMap((keyBy) =>
      (['off', 'retry', 'dlq'] as const).flatMap((poison) =>
        [1, 2, 3, 4].map((consumerCount) => ({ channel, keyBy, poison, consumerCount })),
      ),
    ),
  )
  const preset = (id: string) => {
    const found = CHANNEL_PRESETS.find((p) => p.id === id)
    if (!found) throw new Error(`no preset ${id}`)
    return found
  }

  it.each(CHANNEL_PRESETS)('preset $id has its own label', (p) => {
    expect(channelPresetLabel(p.id)).toBe(p.label)
  })

  it('preset normal keeps every parcel in order', () => {
    expect(simulateChannel(preset('normal').config).unorderedParcels).toEqual([])
  })

  it('preset late shows a late reader on a queue getting nothing', () => {
    const { config: c } = preset('late')
    expect({ channel: c.channel, data: laneOf(simulateChannel(c), 'data').deliveries.length }).toEqual({
      channel: 'queue',
      data: 0,
    })
  })

  it('preset depot shows one hot partition', () => {
    expect(simulateChannel(preset('depot').config).verdictLines.join(' ')).toContain('so its partition is hot')
  })

  it('preset poison shows scans blocked behind the poison scan', () => {
    expect(notifications(simulateChannel(preset('poison').config)).some((d) => d.status === 'blocked')).toBe(true)
  })

  const marked = (result: ChannelResult) =>
    result.lanes.flatMap((lane) => lane.deliveries.filter((d) => showsOrderWarning(result, lane, d)))

  it('marks every ok notification delivery on a queue, but not the failing poison scan', () => {
    const queue = simulateChannel(config({ channel: 'queue', poison: 'retry' }))
    // Every scan but the poison one, which never succeeds.
    expect(marked(queue).length).toBe(SCANS.length - 1)
    expect(marked(queue).some((d) => d.seq === POISON_SEQ)).toBe(false)
  })

  it('does not mark a data-team delivery', () => {
    const queue = simulateChannel(config({ channel: 'queue' }))
    const lane = laneOf(queue, 'n1')
    const ok = lane.deliveries[0]
    expect(showsOrderWarning(queue, lane, ok)).toBe(true)
    expect(showsOrderWarning(queue, { ...lane, role: 'data-team' }, ok)).toBe(false)
  })

  it.each(['log', 'pubsub'] as const)('marks nothing on a %s where every parcel stays in order', (channel) => {
    expect(marked(simulateChannel(config({ channel })))).toEqual([])
  })

  it.each(combinations)(
    'never repeats a verdict line: $channel, key $keyBy, poison $poison, $consumerCount consumers',
    (c) => {
      const { verdictLines: verdict } = simulateChannel(config({ ...c, dataTeam: 'live' }))
      expect(verdict.filter((line, i) => verdict.indexOf(line) !== i)).toEqual([])
    },
  )
})

describe('headers', () => {
  const delivery = { seq: 0, slot: 0, status: 'ok' as const, partition: 1, offset: 0 }

  it('shows the record key that matches the chosen partition key', () => {
    const key = (k: ChannelConfig['keyBy']) => headersFor({ channel: 'log', keyBy: k }, delivery)[0]
    expect([key('parcel'), key('depot'), key('none')]).toEqual([
      ['key', 'P-4711'],
      ['key', 'BRN'],
      ['key', 'null'],
    ])
  })

  it('uses the CloudEvents Kafka binding prefix on the log', () => {
    const names = headersFor({ channel: 'log', keyBy: 'parcel' }, delivery).map(([k]) => k)
    expect(names.filter((n) => n.startsWith('ce'))).toEqual(['ce_specversion', 'ce_type', 'ce_source', 'ce_id'])
  })

  it('uses the CloudEvents NATS prefix on pub/sub', () => {
    const names = headersFor({ channel: 'pubsub', keyBy: 'parcel' }, delivery).map(([k]) => k)
    expect(names.filter((n) => n.startsWith('ce'))).toEqual(['ce-specversion', 'ce-type', 'ce-source', 'ce-id'])
  })

  it('shows a receive count over the redrive limit for a dead-lettered queue message', () => {
    const headers = headersFor({ channel: 'queue', keyBy: 'parcel' }, { ...delivery, status: 'dead-lettered' })
    expect(headers).toContainEqual(['ApproximateReceiveCount', 'over maxReceiveCount (5)'])
  })

  it.each([
    ['ok', '1'],
    ['failing', 'rising with each retry'],
  ] as const)('shows the receive count for a %s queue message', (status, count) => {
    expect(headersFor({ channel: 'queue', keyBy: 'parcel' }, { ...delivery, status })).toContainEqual([
      'ApproximateReceiveCount',
      count,
    ])
  })
})
