import { keyOf, scanOf, type ChannelConfig, type Delivery } from './channel'

const EVENT_TYPE = 'ParcelScanned'
/** SQS moves a message to the dead-letter queue once its receive count exceeds the redrive policy's maxReceiveCount (5 here). */
const DEAD_LETTERED_RECEIVE_COUNT_TEXT = 'over maxReceiveCount (5)'
/** Retried forever: no redrive policy, so the count keeps rising. */
const RISING_RECEIVE_COUNT_TEXT = 'rising with each retry'

/**
 * What one delivered scan carries on the chosen kind of broker: record fields (key, partition,
 * offset, subject) and headers or attributes, under the names that broker's tools show.
 * CloudEvents attributes use the Kafka binding's ce_ prefix on the log and ce- on NATS.
 */
export function headersFor(config: Pick<ChannelConfig, 'channel' | 'keyBy'>, d: Delivery): [string, string][] {
  const scan = scanOf(d.seq)
  const id = `scan-${String(d.seq + 1).padStart(2, '0')}`
  const source = `/scanners/${scan.depot}`
  if (config.channel === 'log') {
    return [
      ['key', keyOf(scan, config.keyBy) ?? 'null'],
      ['partition', String(d.partition ?? '-')],
      ['offset', String(d.offset ?? '-')],
      ['ce_specversion', '1.0'],
      ['ce_type', EVENT_TYPE],
      ['ce_source', source],
      ['ce_id', id],
    ]
  }
  if (config.channel === 'queue') {
    const receiveCount =
      d.status === 'dead-lettered'
        ? DEAD_LETTERED_RECEIVE_COUNT_TEXT
        : d.status === 'failing'
          ? RISING_RECEIVE_COUNT_TEXT
          : '1'
    return [
      ['MessageId', id],
      ['ApproximateReceiveCount', receiveCount],
      ['MessageAttributes.type', EVENT_TYPE],
    ]
  }
  return [
    ['subject', `scans.${scan.depot}.${scan.parcel}`],
    ['ce-specversion', '1.0'],
    ['ce-type', EVENT_TYPE],
    ['ce-source', source],
    ['ce-id', id],
  ]
}
