import { describe, expect, it } from 'vitest'
import {
  POISON_SEQ,
  PRESETS,
  presetLabel,
  SCANS,
  showsOrderWarning,
  simulate,
  type ChannelConfig,
  type ChannelResult,
} from './channel'
import { headersFor } from './headers'

/** Every field explicit, so a preset change cannot silently change what a test checks. */
const config = (overrides: Partial<ChannelConfig> = {}): ChannelConfig => ({
  channel: 'log',
  consumers: 2,
  partitions: 3,
  key: 'parcel',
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
    const steps = (parcel: string) => SCANS.filter((s) => s.parcel === parcel).map((s) => s.step)
    expect({ a: steps('P-4711'), b: steps('P-4712'), c: steps('P-4713') }).toEqual({
      a: [1, 2, 3, 4],
      b: [1, 2, 3, 4],
      c: [1, 2, 3, 4],
    })
  })

  it('keeps every parcel in order on a log keyed by parcel', () => {
    const result = simulate(config())
    expect(result.unorderedParcels).toEqual([])
    expect(result.verdict).toContain('Every parcel stays in one partition, so its scans are handled in order.')
  })

  it('delivers each scan once to the notification group on a log', () => {
    expect(
      notifications(simulate(config()))
        .map((d) => d.seq)
        .sort((a, b) => a - b),
    ).toEqual(SCANS.map((s) => s.seq))
  })

  it('leaves members beyond the partition count idle and says why', () => {
    const result = simulate(config({ consumers: 4, partitions: 3 }))
    expect(result.idle).toEqual(['n4'])
    expect(result.verdict.join(' ')).toContain('members beyond the partition count get nothing')
  })

  it('names too few keys, not too few partitions, when an owned partition stays empty', () => {
    const result = simulate(config({ consumers: 4, partitions: 4 }))
    expect(result.idle).toEqual(['n4'])
    expect(result.verdict.join(' ')).toContain('the key has only 3 distinct values')
    expect(result.verdict.join(' ')).not.toContain('beyond the partition count')
  })

  it('reports a hot key when one depot fills its partition', () => {
    const result = simulate(config({ consumers: 3, key: 'depot' }))
    const zrhScans = SCANS.filter((s) => s.depot === 'ZRH').length
    expect(result.verdict.join(' ')).toContain(`holds ${zrhScans} of 12 scans: key ZRH has more records`)
  })

  it('reports colliding keys, not a hot key, when two parcels share a partition', () => {
    const verdict = simulate(config({ partitions: 2 })).verdict.join(' ')
    expect(verdict).toContain('keys P-4711 and P-4713 land in the same partition')
  })

  it.each([3, 4])('reports no hot partition when parcel keys spread evenly over %i partitions', (partitions) => {
    expect(simulate(config({ partitions })).verdict.join(' ')).not.toContain('holds')
  })

  it('reports no hot partition for a share group, which does not assign partitions', () => {
    expect(simulate(config({ groupMode: 'share', key: 'depot' })).verdict.join(' ')).not.toContain('holds')
  })

  it('loses parcel order on a log without a key, which spreads records round-robin', () => {
    expect(simulate(config({ key: 'none', partitions: 2 })).unorderedParcels).toEqual(['P-4711', 'P-4712', 'P-4713'])
  })

  it('loses parcel order on a log keyed by depot, even with one instance', () => {
    const result = simulate(config({ consumers: 1, key: 'depot' }))
    expect(result.unorderedParcels).toEqual(['P-4711', 'P-4712', 'P-4713'])
    expect(result.verdict.join(' ')).toContain('A log keeps order only within a partition')
  })

  it('splits scans between competing workers on a queue, so parcel order is not guaranteed', () => {
    const result = simulate(config({ channel: 'queue' }))
    expect([laneOf(result, 'n1').deliveries.length, laneOf(result, 'n2').deliveries.length]).toEqual([6, 6])
    expect(result.unorderedParcels).toEqual(['P-4711', 'P-4712', 'P-4713'])
  })

  it('splits scans in a share group the same way', () => {
    const result = simulate(config({ groupMode: 'share', consumers: 4 }))
    expect(result.idle).toEqual([])
    expect(notifications(result)).toHaveLength(12)
  })

  it('gives a live data team on a log its own copy of every scan', () => {
    const result = simulate(config({ dataTeam: 'live' }))
    expect({ data: laneOf(result, 'data').deliveries.length, notifications: notifications(result).length }).toEqual({
      data: 12,
      notifications: 12,
    })
  })

  it('gives a late data team everything on a log and nothing on a queue or pub/sub', () => {
    const data = (channel: ChannelConfig['channel']) =>
      laneOf(simulate(config({ channel, dataTeam: 'late' })), 'data').deliveries.length
    expect({ log: data('log'), queue: data('queue'), pubsub: data('pubsub') }).toEqual({ log: 12, queue: 0, pubsub: 0 })
  })

  it('lets a live data team on the same queue take scans from the workers', () => {
    const result = simulate(config({ channel: 'queue', dataTeam: 'live' }))
    expect({ data: laneOf(result, 'data').deliveries.length, notifications: notifications(result).length }).toEqual({
      data: 4,
      notifications: 8,
    })
    expect(result.verdict).toContain('The data team reads the same queue, so 4 of 12 scans never reach notifications.')
  })

  it('says the notification instances never saw a poison scan the data team took', () => {
    const result = simulate(config({ channel: 'queue', dataTeam: 'live', consumers: 4, poison: 'retry' }))
    expect(laneOf(result, 'data').deliveries.map((d) => d.seq)).toContain(POISON_SEQ)
    expect(result.verdict.join(' ')).toContain('the notification instances never saw it')
  })

  it('copies every scan to every pub/sub subscriber and does not call that out of order', () => {
    const result = simulate(config({ channel: 'pubsub', consumers: 3 }))
    expect(result.lanes.map((l) => l.deliveries.length)).toEqual([12, 12, 12])
    expect(result.unorderedParcels).toEqual([])
    expect(result.verdict.join(' ')).toContain('3 SMS per scan')
  })

  it('blocks the rest of the lane when a poison scan is retried forever on a log', () => {
    // P-4712 is keyed to partition 1, which the second of two instances owns; the poison scan is its second scan.
    const result = simulate(config({ poison: 'retry' }))
    expect(laneOf(result, 'n2').deliveries.map((d) => [d.seq, d.status])).toEqual([
      [1, 'ok'],
      [POISON_SEQ, 'failing'],
      [7, 'blocked'],
      [10, 'blocked'],
    ])
    expect(result.verdict.join(' ')).toContain('blocks 2 scans')
  })

  it('moves the poison scan to a dead-letter topic after it was tried', () => {
    const result = simulate(config({ poison: 'dlq' }))
    const dlq = laneOf(result, 'dlq')
    const original = notificationOf(result, POISON_SEQ)
    expect(dlq.label).toBe('scans.DLT')
    expect(dlq.deliveries.map((d) => [d.seq, d.partition, d.offset])).toEqual([[POISON_SEQ, 0, 0]])
    expect(dlq.deliveries[0].slot).toBe(original.slot + 1)
    expect(notifications(result).filter((d) => d.status === 'blocked')).toEqual([])
  })

  it('moves the poison scan to a dead-letter queue on a queue', () => {
    const result = simulate(config({ channel: 'queue', poison: 'dlq' }))
    expect(laneOf(result, 'dlq').label).toBe('scans-dlq')
    expect(result.verdict.join(' ')).toContain('moved to the dead-letter queue')
  })

  it('retries the poison scan on a queue while every other scan succeeds', () => {
    const result = simulate(config({ channel: 'queue', poison: 'retry' }))
    expect(statusOf(result).filter(([, status]) => status !== 'ok')).toEqual([[POISON_SEQ, 'failing']])
  })

  it('says pub/sub has nothing to dead-letter and the failed scan is lost', () => {
    const result = simulate(config({ channel: 'pubsub', poison: 'dlq' }))
    expect(result.lanes.some((l) => l.role === 'dlq')).toBe(false)
    expect(statusOf(result).filter(([, status]) => status !== 'ok')).toEqual([
      [POISON_SEQ, 'lost'],
      [POISON_SEQ, 'lost'],
    ])
    expect(result.verdict.join(' ')).toContain('nothing to dead-letter')
  })

  it('does not redeliver on pub/sub when told to retry', () => {
    const result = simulate(config({ channel: 'pubsub', poison: 'retry' }))
    expect(result.verdict.join(' ')).toContain('at-most-once')
  })

  it.each(['retry', 'dlq'] as const)('caps share-group redelivery with poison %s, blocking nothing', (poison) => {
    const result = simulate(config({ groupMode: 'share', poison }))
    expect(result.lanes.some((l) => l.role === 'dlq')).toBe(false)
    expect(statusOf(result).filter(([, status]) => status !== 'ok')).toEqual([[POISON_SEQ, 'archived']])
    expect(result.verdict.join(' ')).toContain('delivery count limit (5 by default), then archives it')
  })

  const combinations = (['log', 'queue', 'pubsub'] as const).flatMap((channel) =>
    (['parcel', 'depot', 'none'] as const).flatMap((key) =>
      (['off', 'retry', 'dlq'] as const).flatMap((poison) =>
        [1, 2, 3, 4].map((consumers) => ({ channel, key, poison, consumers })),
      ),
    ),
  )
  it.each(PRESETS)('preset $id has a label and shows what its prompt asks about', (preset) => {
    const result = simulate(preset.config)
    const outcome = {
      normal: () => result.unorderedParcels.length === 0,
      late: () => laneOf(result, 'data').deliveries.length === 0 && preset.config.channel === 'queue',
      depot: () => result.verdict.join(' ').includes('so its partition is hot'),
      poison: () => notifications(result).some((d) => d.status === 'blocked'),
    }[preset.id]
    expect(presetLabel(preset.id)).toBe(preset.label)
    expect(outcome()).toBe(true)
  })

  it('marks only ok notification deliveries of unordered parcels', () => {
    const marked = (result: ChannelResult) =>
      result.lanes.flatMap((lane) => lane.deliveries.filter((d) => showsOrderWarning(result, lane, d)))
    const queue = simulate(config({ channel: 'queue', poison: 'retry' }))
    expect(marked(queue).length).toBe(11)
    expect(marked(queue).some((d) => d.seq === POISON_SEQ)).toBe(false)
    const lane = laneOf(queue, 'n1')
    const ok = lane.deliveries.find((d) => d.status === 'ok')
    if (!ok) throw new Error('n1 has no ok delivery')
    expect(showsOrderWarning(queue, lane, ok)).toBe(true)
    expect(showsOrderWarning(queue, { ...lane, role: 'data-team' }, ok)).toBe(false)
    expect(marked(simulate(config()))).toEqual([])
    expect(marked(simulate(config({ channel: 'pubsub' })))).toEqual([])
  })

  it.each(combinations)(
    'never repeats a verdict line: $channel, key $key, poison $poison, $consumers consumers',
    (c) => {
      const { verdict } = simulate(config({ ...c, dataTeam: 'live' }))
      expect(verdict.filter((line, i) => verdict.indexOf(line) !== i)).toEqual([])
    },
  )
})

describe('headers', () => {
  const delivery = { seq: 0, slot: 0, status: 'ok' as const, partition: 1, offset: 0 }

  it('shows the record key that matches the chosen partition key', () => {
    const key = (k: ChannelConfig['key']) => headersFor({ channel: 'log', key: k }, delivery)[0]
    expect([key('parcel'), key('depot'), key('none')]).toEqual([
      ['key', 'P-4711'],
      ['key', 'BRN'],
      ['key', 'null'],
    ])
  })

  it('uses the CloudEvents Kafka binding prefix on the log', () => {
    const names = headersFor({ channel: 'log', key: 'parcel' }, delivery).map(([k]) => k)
    expect(names.filter((n) => n.startsWith('ce'))).toEqual(['ce_specversion', 'ce_type', 'ce_source', 'ce_id'])
  })

  it('uses the CloudEvents NATS prefix on pub/sub', () => {
    const names = headersFor({ channel: 'pubsub', key: 'parcel' }, delivery).map(([k]) => k)
    expect(names.filter((n) => n.startsWith('ce'))).toEqual(['ce-specversion', 'ce-type', 'ce-source', 'ce-id'])
  })

  it('shows a receive count over the redrive limit for a dead-lettered queue message', () => {
    const headers = headersFor({ channel: 'queue', key: 'parcel' }, { ...delivery, status: 'dead-lettered' })
    expect(headers).toContainEqual(['ApproximateReceiveCount', 'over maxReceiveCount (5)'])
  })

  it.each([
    ['ok', '1'],
    ['failing', 'rising with each retry'],
  ] as const)('shows the receive count for a %s queue message', (status, count) => {
    expect(headersFor({ channel: 'queue', key: 'parcel' }, { ...delivery, status })).toContainEqual([
      'ApproximateReceiveCount',
      count,
    ])
  })
})
