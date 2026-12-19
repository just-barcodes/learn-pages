import { describe, expect, it } from 'vitest'
import {
  CRASH_PRESETS,
  productChecks,
  simulateCrash,
  stepsFor,
  withValidCrashPoint,
  type CrashConfig,
  type StepId,
} from './crash'

/** Every field explicit, so a preset change cannot silently change what a test checks. */
const config = (overrides: Partial<CrashConfig> = {}): CrashConfig => ({
  publish: 'outbox',
  ack: 'after-work',
  hasInbox: false,
  hasSmsKey: false,
  crashAfter: 'none',
  ...overrides,
})

const outcome = (c: CrashConfig) => {
  const r = simulateCrash(c)
  return { copies: r.copies, deliveries: r.deliveries, sms: r.sms, rows: r.rows }
}

const crashLines = (c: CrashConfig) => simulateCrash(c).trace.filter((l) => l.kind === 'crash')

describe('crash point model', () => {
  it('sends one SMS and writes one row without a crash', () => {
    expect(outcome(config())).toEqual({ copies: 1, deliveries: 1, sms: 1, rows: 1 })
  })

  it('loses the event when a dual write crashes between commit and publish', () => {
    const c = config({ publish: 'dual', crashAfter: 'commit' })
    expect(outcome(c)).toEqual({ copies: 0, deliveries: 0, sms: 0, rows: 0 })
    expect(simulateCrash(c).verdict).toMatch(/never published/)
  })

  it('publishes after a restart when the outbox commit was followed by a crash', () => {
    const c = config({ crashAfter: 'commit' })
    expect(outcome(c)).toEqual({ copies: 1, deliveries: 1, sms: 1, rows: 1 })
    const restart = simulateCrash(c).trace.find((l) => l.text === 'After the restart the relay finds the unsent row.')
    expect(restart?.kind).toBe('step')
  })

  it('publishes twice when the relay crashes before marking the row sent', () => {
    expect(outcome(config({ crashAfter: 'relay' }))).toEqual({ copies: 2, deliveries: 2, sms: 2, rows: 2 })
  })

  it('absorbs the relay duplicate with an inbox', () => {
    const c = config({ crashAfter: 'relay', hasInbox: true })
    expect(outcome(c)).toEqual({ copies: 2, deliveries: 2, sms: 1, rows: 1 })
    expect(simulateCrash(c).verdict).toMatch(/absorbed by the handler/)
  })

  it('loses the SMS when the event is acknowledged on receipt and the handler crashes', () => {
    const c = config({ ack: 'on-receipt', crashAfter: 'db' })
    expect(outcome(c)).toEqual({ copies: 1, deliveries: 1, sms: 0, rows: 1 })
    expect(simulateCrash(c).verdict).toMatch(/at-most-once/)
  })

  it('loses nothing when the event is acknowledged on receipt and the crash comes after the SMS', () => {
    const c = config({ ack: 'on-receipt', crashAfter: 'sms' })
    const r = simulateCrash(c)
    expect(outcome(c)).toEqual({ copies: 1, deliveries: 1, sms: 1, rows: 1 })
    expect(r.trace.some((l) => l.kind === 'lost')).toBe(false)
    expect(r.verdict).toMatch(/nothing had to be repeated/)
    expect(r.verdict).toMatch(/one step earlier would have lost the SMS/)
  })

  it('sends two SMS when the handler crashes after the SMS and before the acknowledgement', () => {
    const c = config({ crashAfter: 'sms' })
    expect(outcome(c)).toEqual({ copies: 1, deliveries: 2, sms: 2, rows: 2 })
    expect(simulateCrash(c).verdict).toMatch(/redelivered after the crash/)
    expect(simulateCrash(c).verdict).toMatch(/a crash between that commit and the SMS then loses the SMS/)
  })

  it('skips the redelivery with an inbox when the crash comes after the SMS', () => {
    expect(outcome(config({ crashAfter: 'sms', hasInbox: true }))).toEqual({
      copies: 1,
      deliveries: 2,
      sms: 1,
      rows: 1,
    })
  })

  it.each([false, true])(
    'loses the SMS with an inbox when the crash comes between the commit and the SMS (key %s)',
    (hasSmsKey) => {
      const c = config({ crashAfter: 'db', hasInbox: true, hasSmsKey })
      expect(outcome(c)).toEqual({ copies: 1, deliveries: 2, sms: 0, rows: 1 })
      expect(simulateCrash(c).verdict).toMatch(/Send the SMS before recording the inbox entry/)
    },
  )

  it('sends one SMS but writes two rows with an idempotency key and no inbox', () => {
    const c = config({ crashAfter: 'sms', hasSmsKey: true })
    expect(outcome(c)).toEqual({ copies: 1, deliveries: 2, sms: 1, rows: 2 })
    expect(simulateCrash(c).verdict).toMatch(/2 notification rows/)
  })

  it.each(['receive', 'sms', 'ack'] as const)(
    'gets one SMS and one row with inbox and key when the consumer crashes after %s',
    (crashAfter) => {
      const r = outcome(config({ crashAfter, hasInbox: true, hasSmsKey: true }))
      expect({ sms: r.sms, rows: r.rows }).toEqual({ sms: 1, rows: 1 })
    },
  )

  it.each<[Partial<CrashConfig>, StepId]>([
    [{}, 'commit'],
    [{}, 'relay'],
    [{}, 'mark'],
    [{ publish: 'dual' }, 'publish'],
    [{}, 'receive'],
    [{}, 'db'],
    [{}, 'sms'],
    [{}, 'ack'],
  ])('shows exactly one crash for every offered crash point (%o after %s)', (overrides, crashAfter) => {
    expect(crashLines(config({ ...overrides, crashAfter }))).toHaveLength(1)
  })

  it.each<[Partial<CrashConfig>, StepId]>([
    [{}, 'mark'],
    [{}, 'ack'],
    [{ publish: 'dual' }, 'publish'],
  ])('does not claim an absorbed duplicate when nothing was repeated (%o after %s)', (overrides, crashAfter) => {
    const r = simulateCrash(config({ ...overrides, crashAfter }))
    expect(outcome(config({ ...overrides, crashAfter }))).toEqual({ copies: 1, deliveries: 1, sms: 1, rows: 1 })
    expect(r.verdict).toMatch(/nothing had to be repeated/)
  })

  it.each<[Partial<CrashConfig>, StepId]>([
    [{}, 'commit'],
    [{}, 'mark'],
    [{ publish: 'dual' }, 'publish'],
  ])('does not warn about an earlier crash for a producer-side crash (%o after %s)', (overrides, crashAfter) => {
    expect(simulateCrash(config({ ...overrides, ack: 'on-receipt', crashAfter })).verdict).not.toMatch(
      /one step earlier/,
    )
  })

  it('credits the broker, not the handler, when the crash comes before anything was written', () => {
    const c = config({ crashAfter: 'receive' })
    const r = simulateCrash(c)
    expect(outcome(c)).toEqual({ copies: 1, deliveries: 2, sms: 1, rows: 1 })
    expect(r.verdict).toMatch(/crash came before anything was written/)
    expect(r.verdict).not.toMatch(/absorbed/)
  })

  it('lists an acknowledge step only when acknowledging after the work', () => {
    const ids = (ack: CrashConfig['ack']) => stepsFor(config({ ack })).map((s) => s.id)
    expect(ids('after-work')).toEqual(['commit', 'relay', 'mark', 'receive', 'db', 'sms', 'ack'])
    expect(ids('on-receipt')).toEqual(['commit', 'relay', 'mark', 'receive', 'db', 'sms'])
  })

  it('lists commit and publish as the dual write steps', () => {
    const ids = stepsFor(config({ publish: 'dual' })).map((s) => s.id)
    expect(ids.slice(0, 2)).toEqual(['commit', 'publish'])
  })

  it('turns a crash point the step list no longer offers into no crash', () => {
    expect(withValidCrashPoint(config({ publish: 'dual', crashAfter: 'relay' })).crashAfter).toBe('none')
    expect(withValidCrashPoint(config({ ack: 'on-receipt', crashAfter: 'ack' })).crashAfter).toBe('none')
    expect(withValidCrashPoint(config({ crashAfter: 'mark' })).crashAfter).toBe('mark')
  })

  it('treats a crash point that is not offered as no crash when simulating', () => {
    const r = simulateCrash(config({ publish: 'dual', crashAfter: 'relay' }))
    expect(r.verdict).toBe('No crash: one event, one row, one SMS.')
  })

  it('credits broker deduplication only with the relay duplicate, and Kafka never', () => {
    const changes = (c: CrashConfig) =>
      Object.fromEntries(productChecks(c, simulateCrash(c)).map((p) => [p.product, p.doesChangeOutcome]))
    expect(changes(config({ crashAfter: 'relay' }))).toEqual({ Kafka: false, 'SQS FIFO': true, 'NATS JetStream': true })
    expect(changes(config({ crashAfter: 'sms' }))).toEqual({ Kafka: false, 'SQS FIFO': false, 'NATS JetStream': false })
  })

  it('explains a loss after acknowledging on receipt as a loss, not a redelivery', () => {
    const c = config({ ack: 'on-receipt', crashAfter: 'db' })
    const why = productChecks(c, simulateCrash(c)).map((p) => p.why)
    expect(why.every((w) => !/redelivered|received again|whether a redelivery/.test(w))).toBe(true)
    expect(why.filter((w) => /already acknowledged|committed before the work/.test(w))).toHaveLength(3)
  })

  it('says there was no crash when Kafka has nothing to explain', () => {
    const kafka = productChecks(config(), simulateCrash(config())).find((p) => p.product === 'Kafka')
    expect(kafka?.why).toMatch(/^No crash in this run\./)
  })

  it('leaves a redelivered side effect to the handler, not to Kafka', () => {
    const c = config({ crashAfter: 'sms' })
    const kafka = productChecks(c, simulateCrash(c)).find((p) => p.product === 'Kafka')
    expect(kafka?.why).toMatch(/whether a redelivery runs them again is up to the handler/)
  })

  it('has presets whose outcomes differ', () => {
    const results = CRASH_PRESETS.map((p) => JSON.stringify(outcome(p.config)))
    expect(new Set(results).size).toBe(CRASH_PRESETS.length)
  })
})
