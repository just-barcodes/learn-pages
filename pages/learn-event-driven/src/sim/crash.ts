// Interaction B (crash point). One ParcelDelivered goes from the parcel service through the
// broker to the notification service, which writes a row and sends an SMS. The reader picks the
// step after which one process crashes; the model replays what the restarted processes and the
// broker do next and counts what the customer and the databases end up with.

export type PublishMode = 'dual' | 'outbox'
export type AckMode = 'on-receipt' | 'after-work'

export type StepId = 'commit' | 'publish' | 'relay' | 'mark' | 'receive' | 'db' | 'sms' | 'ack'

export interface CrashConfig {
  publish: PublishMode
  ack: AckMode
  /** The notification service records the event id in an inbox table, in the same transaction as its row. */
  hasInbox: boolean
  /** The SMS provider receives the event id as an idempotency key and drops a second request with it. */
  hasSmsKey: boolean
  /** The step after which the process running it crashes, or none. */
  crashAfter: StepId | 'none'
}

export interface Step {
  id: StepId
  side: 'producer' | 'consumer'
  label: string
}

export const SIMPLIFIES =
  'One crash per run, restarts are instant, the broker redelivers anything not acknowledged, and the deduplication windows are assumed not to have expired.'

export function stepsFor(config: Pick<CrashConfig, 'publish' | 'ack' | 'hasInbox' | 'hasSmsKey'>): Step[] {
  const producer: Step[] =
    config.publish === 'dual'
      ? [
          { id: 'commit', side: 'producer', label: 'Parcel service commits status DELIVERED' },
          { id: 'publish', side: 'producer', label: 'Parcel service publishes ParcelDelivered' },
        ]
      : [
          {
            id: 'commit',
            side: 'producer',
            label: 'Parcel service commits DELIVERED and an outbox row in one transaction',
          },
          { id: 'relay', side: 'producer', label: 'Relay publishes the outbox row' },
          { id: 'mark', side: 'producer', label: 'Relay marks the outbox row sent' },
        ]
  const consumer: Step[] = [
    {
      id: 'receive',
      side: 'consumer',
      label:
        config.ack === 'on-receipt'
          ? 'Notifications receives the event and acknowledges it'
          : 'Notifications receives the event',
    },
    {
      id: 'db',
      side: 'consumer',
      label: config.hasInbox
        ? 'Writes its notification row and the event id to the inbox, one transaction'
        : 'Writes its notification row',
    },
    {
      id: 'sms',
      side: 'consumer',
      label: config.hasSmsKey ? 'Sends the SMS with the event id as idempotency key' : 'Sends the SMS',
    },
    ...(config.ack === 'after-work' ? [{ id: 'ack', side: 'consumer', label: 'Acknowledges the event' } as const] : []),
  ]
  return [...producer, ...consumer]
}

/** A crash point that the step list no longer offers becomes "no crash". */
export function withValidCrashPoint(config: CrashConfig): CrashConfig {
  const isOffered = stepsFor(config).some((s) => s.id === config.crashAfter)
  return config.crashAfter === 'none' || isOffered ? config : { ...config, crashAfter: 'none' }
}

export type TraceKind = 'step' | 'crash' | 'redelivery' | 'skip' | 'dropped' | 'lost'

export interface TraceLine {
  kind: TraceKind
  text: string
}

export interface CrashResult {
  trace: TraceLine[]
  /** Copies of the event the broker handed to Notifications. */
  copies: number
  /** Deliveries to Notifications, counting redeliveries. */
  deliveries: number
  /** SMS the customer received. */
  sms: number
  /** Rows in the notification service's table. */
  rows: number
  verdict: string
}

/** A broker feature that promises "exactly-once" in some form, and whether it changes this run. */
export interface ProductCheck {
  product: string
  feature: string
  doesChangeOutcome: boolean
  why: string
}

/** What the notification service and the SMS provider have recorded so far. */
interface ConsumerState {
  rows: number
  sms: number
  inboxHoldsEventId: boolean
  providerSawSmsKey: boolean
}

interface Attempt {
  lines: TraceLine[]
  state: ConsumerState
  didCrash: boolean
  /** The broker has been told the event is done. */
  wasAcked: boolean
  /** The row and the SMS were both handled before the crash, if there was one. */
  isWorkDone: boolean
}

const stepLine = (text: string): TraceLine => ({ kind: 'step', text })
const crashLine = (what: string): TraceLine => ({ kind: 'crash', text: `Crash ${what}.` })

/** One delivery attempt. `canCrash` is false once the run's single crash has happened. */
function attempt(config: CrashConfig, canCrash: boolean, before: ConsumerState): Attempt {
  const crashesAfter = (id: StepId) => canCrash && config.crashAfter === id
  const isAckedOnReceipt = config.ack === 'on-receipt'
  const received = [
    stepLine('Notifications receives ParcelDelivered.'),
    ...(isAckedOnReceipt ? [stepLine('It acknowledges at once; the broker forgets the event.')] : []),
  ]
  const stop = (lines: TraceLine[], state: ConsumerState, isWorkDone: boolean): Attempt => ({
    lines,
    state,
    didCrash: true,
    wasAcked: isAckedOnReceipt,
    isWorkDone,
  })

  if (crashesAfter('receive')) return stop([...received, crashLine('before anything is written')], before, false)

  if (config.hasInbox && before.inboxHoldsEventId) {
    const skipped: TraceLine[] = [
      ...received,
      { kind: 'skip', text: 'The event id is already in the inbox: it skips the row and the SMS.' },
      ...(config.ack === 'after-work' ? [stepLine('It acknowledges the duplicate.')] : []),
    ]
    return { lines: skipped, state: before, didCrash: false, wasAcked: true, isWorkDone: true }
  }

  const written: ConsumerState = {
    ...before,
    rows: before.rows + 1,
    inboxHoldsEventId: config.hasInbox || before.inboxHoldsEventId,
  }
  const afterDb = [
    ...received,
    stepLine(config.hasInbox ? 'It commits its row and the inbox entry.' : 'It commits its row.'),
  ]
  if (crashesAfter('db'))
    return stop([...afterDb, crashLine('after the database commit, before the SMS')], written, false)

  const isDropped = config.hasSmsKey && written.providerSawSmsKey
  const sent: ConsumerState = isDropped
    ? written
    : { ...written, sms: written.sms + 1, providerSawSmsKey: config.hasSmsKey || written.providerSawSmsKey }
  const afterSms = [
    ...afterDb,
    isDropped
      ? { kind: 'dropped' as const, text: 'The SMS provider has seen this idempotency key and sends nothing.' }
      : stepLine('The SMS goes out.'),
  ]
  if (crashesAfter('sms')) {
    const what = isAckedOnReceipt ? 'after the SMS' : 'after the SMS, before the acknowledgement'
    return stop([...afterSms, crashLine(what)], sent, true)
  }

  if (isAckedOnReceipt) return { lines: afterSms, state: sent, didCrash: false, wasAcked: true, isWorkDone: true }
  const ackLines = [...afterSms, stepLine('It acknowledges.')]
  if (crashesAfter('ack'))
    return { ...stop([...ackLines, crashLine('after the acknowledgement')], sent, true), wasAcked: true }
  return { lines: ackLines, state: sent, didCrash: false, wasAcked: true, isWorkDone: true }
}

interface Delivered {
  lines: TraceLine[]
  state: ConsumerState
  deliveries: number
  didCrash: boolean
}

/** Delivers one copy until an attempt acknowledges it or a crash loses it. */
function deliverCopy(config: CrashConfig, canCrash: boolean, before: ConsumerState): Delivered {
  const first = attempt(config, canCrash, before)
  if (!first.didCrash) return { lines: first.lines, state: first.state, deliveries: 1, didCrash: false }
  if (first.wasAcked) {
    const after: TraceLine[] = first.isWorkDone
      ? [stepLine('After the restart there is nothing left to do: the work was done and the event acknowledged.')]
      : [{ kind: 'lost', text: 'The event was already acknowledged, so the broker never delivers it again.' }]
    return { lines: [...first.lines, ...after], state: first.state, deliveries: 1, didCrash: true }
  }
  const again = attempt(config, false, first.state)
  return {
    lines: [
      ...first.lines,
      { kind: 'redelivery', text: 'Not acknowledged: after the restart the broker delivers it again.' },
      ...again.lines,
    ],
    state: again.state,
    deliveries: 2,
    didCrash: true,
  }
}

interface Published {
  lines: TraceLine[]
  copies: number
}

function simulateProducer(config: CrashConfig): Published {
  if (config.publish === 'dual') {
    const commitLine = stepLine('Parcel service commits DELIVERED.')
    if (config.crashAfter === 'commit') {
      return {
        lines: [
          commitLine,
          crashLine('before publishing'),
          { kind: 'lost', text: 'After the restart nothing remembers the event: it is never published.' },
        ],
        copies: 0,
      }
    }
    const published = [commitLine, stepLine('It publishes ParcelDelivered.')]
    return {
      lines:
        config.crashAfter === 'publish'
          ? [...published, crashLine('after publishing: the event is already out')]
          : published,
      copies: 1,
    }
  }
  const commitLines = [
    stepLine('Parcel service commits DELIVERED and the outbox row together.'),
    ...(config.crashAfter === 'commit'
      ? [crashLine('before the relay runs'), stepLine('After the restart the relay finds the unsent row.')]
      : []),
  ]
  const relayed = [...commitLines, stepLine('The relay publishes ParcelDelivered.')]
  const marked = stepLine('The relay marks the row sent.')
  if (config.crashAfter === 'relay') {
    return {
      lines: [
        ...relayed,
        crashLine('before the row is marked sent'),
        {
          kind: 'redelivery',
          text: 'After the restart the row still looks unsent: the relay publishes it again, same event id.',
        },
        marked,
      ],
      copies: 2,
    }
  }
  if (config.crashAfter === 'mark') {
    return {
      lines: [...relayed, marked, crashLine('after marking the row sent: nothing is left to republish')],
      copies: 1,
    }
  }
  return { lines: [...relayed, marked], copies: 1 }
}

export function simulateCrash(input: CrashConfig): CrashResult {
  const config = withValidCrashPoint(input)
  const isProducerSide = stepsFor(config).some((s) => s.side === 'producer' && s.id === config.crashAfter)
  const published = simulateProducer(config)
  const empty: ConsumerState = { rows: 0, sms: 0, inboxHoldsEventId: false, providerSawSmsKey: false }
  // Every copy is delivered in turn; the run's single crash can only happen once.
  const copyIndexes = Array.from({ length: published.copies }, (_, i) => i)
  const consumed = copyIndexes.reduce<Delivered>(
    (acc, copyIndex) => {
      const next = deliverCopy(config, config.crashAfter !== 'none' && !isProducerSide && !acc.didCrash, acc.state)
      const arrival: TraceLine[] = copyIndex > 0 ? [{ kind: 'redelivery', text: 'The second copy arrives.' }] : []
      return {
        lines: [...acc.lines, ...arrival, ...next.lines],
        state: next.state,
        deliveries: acc.deliveries + next.deliveries,
        didCrash: acc.didCrash || next.didCrash,
      }
    },
    { lines: [], state: empty, deliveries: 0, didCrash: false },
  )
  const outcome = {
    copies: published.copies,
    deliveries: consumed.deliveries,
    sms: consumed.state.sms,
    rows: consumed.state.rows,
  }
  // A repeat was absorbed only when the handler skipped work or the SMS provider dropped a request.
  const isAbsorbed = consumed.lines.some((line) => line.kind === 'skip' || line.kind === 'dropped')
  return {
    trace: [...published.lines, ...consumed.lines],
    ...outcome,
    verdict: verdictFor(config, outcome, isAbsorbed),
  }
}

function verdictFor(
  config: CrashConfig,
  { copies, deliveries, sms, rows }: Pick<CrashResult, 'copies' | 'deliveries' | 'sms' | 'rows'>,
  isAbsorbed: boolean,
): string {
  if (copies === 0) {
    return 'The parcel is delivered in the database, but the event was never published: no SMS, and no other consumer hears of it. A dual write cannot be made safe by retrying; write the event to an outbox in the same transaction.'
  }
  if (sms === 0) {
    return config.ack === 'on-receipt'
      ? 'Lost: the event was acknowledged before the work was done, so the crash loses the SMS. That is at-most-once. Acknowledge after the work.'
      : 'Lost: the inbox entry was committed before the SMS, so the redelivery is skipped and the SMS is never sent. An inbox makes database effects idempotent, not calls to other systems. Send the SMS before recording the inbox entry, with an idempotency key so a repeat is dropped.'
  }
  if (sms > 1) {
    const cause = copies > 1 ? 'the relay published the event twice' : 'the event was redelivered after the crash'
    return `Duplicate: the customer gets ${sms} SMS because ${cause}. That is at-least-once delivery without an idempotent handler. An inbox stops the second run when the crash comes after its commit, but a crash between that commit and the SMS then loses the SMS; an idempotency key at the SMS provider stops the second SMS wherever the crash comes.`
  }
  if (rows > 1) {
    return `One SMS, but ${rows} notification rows: the handler ran twice. An inbox table (or a unique constraint on the event id) makes the database write idempotent.`
  }
  if (config.crashAfter === 'none') return 'No crash: one event, one row, one SMS.'
  if (isAbsorbed) {
    return 'Exactly one SMS and one row despite the crash: the duplicate delivery was absorbed by the handler, not by the broker.'
  }
  if (deliveries > copies) {
    return 'One event, one row, one SMS: the crash came before anything was written, and the event was not acknowledged, so the broker delivered it again and the handler did the work once.'
  }
  // Only a crash after the SMS has a step before it (the database write) where acknowledging on receipt loses the SMS.
  const earlierCrashNote =
    config.ack === 'on-receipt' && config.crashAfter === 'sms'
      ? ' With acknowledgement on receipt, a crash one step earlier would have lost the SMS.'
      : ''
  return `One event, one row, one SMS: the crash came where nothing had to be repeated.${earlierCrashNote}`
}

const KAFKA_SCOPE = 'Transactions cover consume, produce and offset commit inside Kafka'
const KAFKA_OUTSIDE = `${KAFKA_SCOPE}; the SMS and the database row are outside.`

/** Why Kafka's exactly-once features leave this run's outcome as it is. */
function kafkaWhy(run: {
  isNoCrash: boolean
  isNeverPublished: boolean
  isRelayDuplicate: boolean
  isLostAfterAck: boolean
}): string {
  if (run.isNoCrash) return `No crash in this run. ${KAFKA_OUTSIDE}`
  if (run.isNeverPublished) return 'Nothing was sent, so there is nothing for Kafka to make exactly-once.'
  if (run.isRelayDuplicate) {
    return `The restarted relay is a new producer session, so its second send is not recognised as a retry. ${KAFKA_OUTSIDE}`
  }
  if (run.isLostAfterAck) {
    return `The offset was committed before the work, so Kafka has nothing to redeliver. ${KAFKA_OUTSIDE}`
  }
  return `${KAFKA_SCOPE}. The SMS and the database row are outside, so whether a redelivery runs them again is up to the handler (an inbox or an idempotent write), not Kafka.`
}

/** What three products' "exactly-once" features would change in this run. */
export function productChecks(config: CrashConfig, result: CrashResult): ProductCheck[] {
  const isNoCrash = config.crashAfter === 'none'
  const isRelayDuplicate = config.publish === 'outbox' && config.crashAfter === 'relay'
  const isNeverPublished = result.copies === 0
  const isLostAfterAck = !isNeverPublished && config.ack === 'on-receipt' && result.sms === 0
  const isConsumerSideProblem = !isNeverPublished && (result.sms > 1 || result.rows > 1 || result.sms === 0)
  const sendSide = (redelivered: string, nothing: string) =>
    isLostAfterAck
      ? 'It deduplicates sends only. The consumer acknowledged before the work, and nothing brings back a message that was already acknowledged.'
      : isConsumerSideProblem
        ? redelivered
        : nothing
  return [
    {
      product: 'Kafka',
      feature: 'Idempotent producer and transactions',
      doesChangeOutcome: false,
      why: kafkaWhy({ isNoCrash, isNeverPublished, isRelayDuplicate, isLostAfterAck }),
    },
    {
      product: 'SQS FIFO',
      feature: 'Deduplication id, 5-minute interval',
      doesChangeOutcome: isRelayDuplicate,
      why: isRelayDuplicate
        ? 'The second send carries the same deduplication id within 5 minutes, so SQS drops it.'
        : sendSide(
            'It deduplicates sends only. A message the consumer did not delete becomes visible again and is received again.',
            'Nothing to remove on the send side in this run.',
          ),
    },
    {
      product: 'NATS JetStream',
      feature: 'Nats-Msg-Id, duplicate window (2 min default)',
      doesChangeOutcome: isRelayDuplicate,
      why: isRelayDuplicate
        ? 'The second publish carries the same Nats-Msg-Id inside the duplicate window, so the stream stores it once.'
        : sendSide(
            'It deduplicates publishes only. An unacknowledged message is redelivered after AckWait.',
            'Nothing to remove on the publish side in this run.',
          ),
    },
  ]
}

export type CrashPresetId = 'ack-on-receipt' | 'ack-after-work' | 'inbox' | 'dual-write'

const BASE_CONFIG: CrashConfig = {
  publish: 'outbox',
  ack: 'after-work',
  hasInbox: false,
  hasSmsKey: false,
  crashAfter: 'sms',
}

export const CRASH_PRESETS: { id: CrashPresetId; label: string; config: CrashConfig }[] = [
  {
    id: 'ack-on-receipt',
    label: 'Acknowledge on receipt',
    config: { ...BASE_CONFIG, ack: 'on-receipt', crashAfter: 'db' },
  },
  { id: 'ack-after-work', label: 'Acknowledge after the work', config: BASE_CONFIG },
  { id: 'inbox', label: 'With an inbox', config: { ...BASE_CONFIG, hasInbox: true } },
  {
    id: 'dual-write',
    label: 'Dual write, no outbox',
    config: { ...BASE_CONFIG, publish: 'dual', crashAfter: 'commit' },
  },
]
