// Interaction C (reroute saga). Customer service asks to reroute parcel P-4711. Four local
// transactions follow: cancel the route, assign a courier, charge the fee, notify the customer.
// The model lists every message the run sends, in order, under choreography (services react to
// each other's events) or orchestration (one saga in the parcel service sends commands), and the
// state each service holds after each message.

export type SagaMode = 'choreography' | 'orchestration'
export type SagaFailure = 'none' | 'courier' | 'charge' | 'notify'

export type ServiceId = 'customer' | 'parcel' | 'routing' | 'couriers' | 'billing' | 'notifications'

export const SERVICES: { id: ServiceId; label: string }[] = [
  { id: 'customer', label: 'Customer service' },
  { id: 'parcel', label: 'Parcel service' },
  { id: 'routing', label: 'Routing' },
  { id: 'couriers', label: 'Couriers' },
  { id: 'billing', label: 'Billing' },
  { id: 'notifications', label: 'Notifications' },
]

export type MessageKind = 'command' | 'reply' | 'event'

/** The state each service shows; a key absent from a message's effects keeps its value. */
export type ServiceState = Record<ServiceId, string>

export interface SagaMessage {
  kind: MessageKind
  name: string
  from: ServiceId
  to: ServiceId[]
  /** What the receivers do, in one line. */
  note: string
  /** State changes once this message is handled. */
  effects: Partial<ServiceState>
  /**
   * True when handling this message undoes an earlier step. Orchestrated, that is the undo command
   * (RestoreRoute); choreographed, the event the undoing service reacts to (CourierAssignmentFailed).
   */
  isCompensation?: boolean
}

export const SIMPLIFIES =
  'Every message arrives once and in order, the failure is permanent except for the notification, which succeeds on its second attempt, and timeouts are left out.'

const IN_TRANSIT = 'IN_TRANSIT'
const REROUTED = 'REROUTED'
const PENDING = 'REROUTE_PENDING'
const ROUTE_CANCELLED = 'Route R-88 cancelled'
const ROUTE_RESTORED = 'Route R-88 restored'
const COURIER_BOOKED = 'Courier C-17 booked'
const COURIER_RELEASED = 'Courier C-17 released'
const FEE_CHARGED = 'Fee CHF 12 charged'
const CHARGE_DECLINED = 'Charge declined'
const TOLD_REJECTED = 'Told: reroute not possible'
const TOLD_CONFIRMED = 'Told: reroute confirmed'
const DATE_SENT = 'New delivery date sent'

export const INITIAL_STATE: ServiceState = {
  customer: 'Reroute requested by phone',
  parcel: IN_TRANSIT,
  routing: 'Route R-88 to Bern',
  couriers: 'No courier booked',
  billing: 'No fee',
  notifications: 'Nothing sent',
}

export interface SagaResult {
  messages: SagaMessage[]
  /** Where the saga's progress is recorded. */
  sagaStateLocation: string
  /** Every subscription or command handler the flow relies on, per service. */
  handlersByService: { service: ServiceId; handles: string[] }[]
  summary: string
}

const rerouteRequest = (note: string): SagaMessage => ({
  kind: 'command',
  name: 'RerouteParcel',
  from: 'customer',
  to: ['parcel'],
  note,
  effects: { parcel: PENDING },
})

function orchestrated(failure: SagaFailure): SagaMessage[] {
  const command = (name: string, to: ServiceId, note: string, effects: Partial<ServiceState> = {}) =>
    ({ kind: 'command', name, from: 'parcel', to: [to], note, effects }) as SagaMessage
  const reply = (name: string, from: ServiceId, note: string, effects: Partial<ServiceState> = {}) =>
    ({ kind: 'reply', name, from, to: ['parcel'], note, effects }) as SagaMessage

  const routeCancelled = [
    rerouteRequest('The reroute saga starts, locks the parcel and begins step 1 of 4: cancel the route.'),
    command('CancelRoute', 'routing', 'Routing cancels route R-88.', { routing: ROUTE_CANCELLED }),
    reply('RouteCancelled', 'routing', 'Step 1 is done; the saga begins step 2: assign a courier.'),
    command('AssignCourier', 'couriers', 'Couriers looks for a courier for the new address.'),
  ]
  const restoreRoute = [
    {
      ...command('RestoreRoute', 'routing', 'Compensation: Routing reinstates route R-88.', {
        routing: ROUTE_RESTORED,
      }),
      isCompensation: true,
    },
    reply('RouteRestored', 'routing', 'The saga ends as rejected, unlocks the parcel and answers Customer service.', {
      parcel: IN_TRANSIT,
      customer: TOLD_REJECTED,
    }),
  ]
  if (failure === 'courier') {
    return [
      ...routeCancelled,
      reply('CourierUnavailable', 'couriers', 'No courier for that area: the saga compensates the steps done so far.'),
      ...restoreRoute,
    ]
  }

  const courierAssigned = [
    ...routeCancelled,
    reply('CourierAssigned', 'couriers', 'Courier C-17 is booked; the saga begins step 3: charge the fee.', {
      couriers: COURIER_BOOKED,
    }),
    command('ChargeRerouteFee', 'billing', 'Billing charges the reroute fee.'),
  ]
  if (failure === 'charge') {
    return [
      ...courierAssigned,
      reply('FeeDeclined', 'billing', 'The card is declined: the saga compensates in reverse order.', {
        billing: CHARGE_DECLINED,
      }),
      {
        ...command('ReleaseCourier', 'couriers', 'Compensation: Couriers frees courier C-17.', {
          couriers: COURIER_RELEASED,
        }),
        isCompensation: true,
      },
      reply('CourierReleased', 'couriers', 'The saga moves on to the next compensation.'),
      ...restoreRoute,
    ]
  }

  const notificationRetry =
    failure === 'notify'
      ? [
          reply(
            'NotificationFailed',
            'notifications',
            'The SMS gateway times out. Notifying cannot be undone and the fee is charged, so the saga retries instead of compensating.',
          ),
          command(
            'NotifyCustomer',
            'notifications',
            'Second attempt, same idempotency key so a late first attempt is not sent twice.',
          ),
        ]
      : []
  return [
    ...courierAssigned,
    reply('FeeCharged', 'billing', 'Past this point the saga only moves forward.', { billing: FEE_CHARGED }),
    command('NotifyCustomer', 'notifications', 'Notifications sends the new delivery date.'),
    ...notificationRetry,
    reply('CustomerNotified', 'notifications', 'The saga completes, unlocks the parcel and answers Customer service.', {
      notifications: DATE_SENT,
      parcel: REROUTED,
      customer: TOLD_CONFIRMED,
    }),
    {
      kind: 'event',
      name: 'ParcelRerouted',
      from: 'parcel',
      to: [],
      note: 'Published for anyone interested, such as ETA and the data team.',
      effects: {},
    },
  ]
}

function choreographed(failure: SagaFailure): SagaMessage[] {
  const event = (name: string, from: ServiceId, to: ServiceId[], note: string, effects: Partial<ServiceState> = {}) =>
    ({ kind: 'event', name, from, to, note, effects }) as SagaMessage
  const compensatingEvent = (...args: Parameters<typeof event>) => ({ ...event(...args), isCompensation: true })

  const routeCancelled = [
    rerouteRequest('The parcel service locks the parcel and announces the request.'),
    event('RerouteRequested', 'parcel', ['routing'], 'Routing reacts by cancelling route R-88.', {
      routing: ROUTE_CANCELLED,
    }),
    event('RouteCancelled', 'routing', ['couriers'], 'Couriers reacts by looking for a courier.'),
  ]
  const routeRestored = event(
    'RouteRestored',
    'routing',
    ['parcel'],
    'The parcel service unlocks the parcel and answers Customer service.',
    { parcel: IN_TRANSIT, customer: TOLD_REJECTED },
  )
  if (failure === 'courier') {
    return [
      ...routeCancelled,
      compensatingEvent(
        'CourierAssignmentFailed',
        'couriers',
        ['routing'],
        'Compensation: Routing reinstates route R-88.',
        { routing: ROUTE_RESTORED },
      ),
      routeRestored,
    ]
  }

  const courierAssigned = [
    ...routeCancelled,
    event('CourierAssigned', 'couriers', ['billing'], 'Billing reacts by charging the fee.', {
      couriers: COURIER_BOOKED,
    }),
  ]
  if (failure === 'charge') {
    return [
      ...courierAssigned,
      compensatingEvent('FeeChargeFailed', 'billing', ['couriers'], 'Compensation: Couriers frees courier C-17.', {
        billing: CHARGE_DECLINED,
        couriers: COURIER_RELEASED,
      }),
      compensatingEvent('CourierReleased', 'couriers', ['routing'], 'Compensation: Routing reinstates route R-88.', {
        routing: ROUTE_RESTORED,
      }),
      routeRestored,
    ]
  }

  const smsRetry: SagaMessage[] =
    failure === 'notify'
      ? [
          {
            kind: 'command',
            name: 'SendSms (retry)',
            from: 'notifications',
            to: ['notifications'],
            note: 'The first SMS attempt times out. Notifications retries from its own queue; nobody else knows or needs to.',
            effects: {},
          },
        ]
      : []
  return [
    ...courierAssigned,
    event(
      'FeeCharged',
      'billing',
      ['notifications', 'parcel'],
      'Notifications sends the new date; the parcel service marks the reroute done and answers Customer service without waiting for the SMS.',
      { billing: FEE_CHARGED, parcel: REROUTED, customer: TOLD_CONFIRMED },
    ),
    ...smsRetry,
    event('CustomerNotified', 'notifications', [], 'Nobody has to react; it is there for the record.', {
      notifications: DATE_SENT,
    }),
  ]
}

const messagesFor = (mode: SagaMode, failure: SagaFailure) =>
  mode === 'orchestration' ? orchestrated(failure) : choreographed(failure)

/** Every handler a service needs for the whole flow, success and failure paths together. */
function handlersFor(mode: SagaMode): SagaResult['handlersByService'] {
  const all = (['none', 'courier', 'charge', 'notify'] as SagaFailure[]).flatMap((f) => messagesFor(mode, f))
  return SERVICES.map(({ id }) => ({
    service: id,
    handles: [...new Set(all.filter((msg) => msg.to.includes(id) && msg.from !== id).map((msg) => msg.name))],
  })).filter((k) => k.handles.length > 0)
}

function summaryFor(mode: SagaMode, failure: SagaFailure, compensations: number): string {
  if (failure === 'courier' || failure === 'charge') {
    const undo = compensations === 1 ? 'One compensation undoes' : `${compensations} compensations undo`
    return `The reroute is rejected. ${undo} the completed steps in reverse order, and the parcel leaves ${PENDING}.`
  }
  if (failure === 'notify') {
    return 'The reroute completes. The failed notification is retried, not compensated: the fee is charged, and an SMS cannot be unsent.'
  }
  return mode === 'orchestration'
    ? `The reroute completes in four local transactions; the parcel leaves ${PENDING} when the saga completes, after the SMS.`
    : `The reroute completes in four local transactions; the parcel leaves ${PENDING} once the fee is charged, before the SMS goes out.`
}

export function simulateSaga(mode: SagaMode, failure: SagaFailure): SagaResult {
  const messages = messagesFor(mode, failure)
  const compensations = messages.filter((msg) => msg.isCompensation).length
  return {
    messages,
    sagaStateLocation:
      mode === 'orchestration'
        ? 'One row in the parcel service’s reroute_saga table: current step, outcome, compensations owed.'
        : 'Nowhere as a whole: each service keeps its own part, and the parcel status is the only shared sign of progress.',
    handlersByService: handlersFor(mode),
    summary: summaryFor(mode, failure, compensations),
  }
}

/** The state of every service after the first `messageCount` messages. */
export function stateAfter(messages: SagaMessage[], messageCount: number): ServiceState {
  return messages
    .slice(0, messageCount)
    .reduce<ServiceState>((state, msg) => ({ ...state, ...msg.effects }), INITIAL_STATE)
}

export type SagaPresetId = 'success' | 'courier' | 'notify'

export const SAGA_PRESETS: { id: SagaPresetId; label: string; config: { failure: SagaFailure } }[] = [
  { id: 'success', label: 'Everything succeeds', config: { failure: 'none' } },
  { id: 'courier', label: 'No courier available', config: { failure: 'courier' } },
  { id: 'notify', label: 'Notification fails after the charge', config: { failure: 'notify' } },
]
