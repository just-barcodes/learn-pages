import { describe, expect, it } from 'vitest'
import { INITIAL_STATE, simulateSaga, stateAfter, type SagaFailure, type SagaMode } from './saga'

const MODES = ['orchestration', 'choreography'] as const

const names = (mode: SagaMode, failure: SagaFailure) => simulateSaga(mode, failure).messages.map((m) => m.name)
const finalState = (mode: SagaMode, failure: SagaFailure) => {
  const { messages } = simulateSaga(mode, failure)
  return stateAfter(messages, messages.length)
}
const handlersOf = (mode: SagaMode, service: string) =>
  simulateSaga(mode, 'none').handlersByService.find((k) => k.service === service)?.handles

describe('reroute saga model', () => {
  it('sends commands and replies when orchestrated, events when choreographed', () => {
    const kinds = (mode: SagaMode) =>
      new Set(
        simulateSaga(mode, 'none')
          .messages.slice(1)
          .map((m) => m.kind),
      )
    expect(kinds('orchestration')).toEqual(new Set(['command', 'reply', 'event']))
    expect(kinds('choreography')).toEqual(new Set(['event']))
  })

  it.each(MODES)('ends rerouted and charged when every step succeeds (%s)', (mode) => {
    expect(finalState(mode, 'none')).toMatchObject({ parcel: 'REROUTED', billing: 'Fee CHF 12 charged' })
  })

  it.each(MODES)('restores the route and never charges when no courier is available (%s)', (mode) => {
    expect(finalState(mode, 'courier')).toMatchObject({
      parcel: 'IN_TRANSIT',
      routing: 'Route R-88 restored',
      billing: 'No fee',
    })
  })

  it('undoes the route by command when orchestrated and by reacting to an event when choreographed', () => {
    expect(names('orchestration', 'courier')).toContain('RestoreRoute')
    expect(names('choreography', 'courier')).toContain('CourierAssignmentFailed')
  })

  it('compensates in reverse order when the charge fails', () => {
    const order = names('orchestration', 'charge')
    expect(order).toContain('ReleaseCourier')
    expect(order).toContain('RestoreRoute')
    expect(order.indexOf('ReleaseCourier')).toBeLessThan(order.indexOf('RestoreRoute'))
  })

  it('releases the courier and restores the route when the charge fails in a choreography', () => {
    expect(finalState('choreography', 'charge')).toMatchObject({
      couriers: 'Courier C-17 released',
      routing: 'Route R-88 restored',
    })
  })

  it.each<[SagaMode, SagaFailure, string[]]>([
    ['orchestration', 'courier', ['RestoreRoute']],
    ['choreography', 'courier', ['CourierAssignmentFailed']],
    ['orchestration', 'charge', ['ReleaseCourier', 'RestoreRoute']],
    ['choreography', 'charge', ['FeeChargeFailed', 'CourierReleased']],
  ])('flags the messages whose handling undoes a step (%s, %s)', (mode, failure, expected) => {
    const flagged = simulateSaga(mode, failure)
      .messages.filter((m) => m.isCompensation)
      .map((m) => m.name)
    expect(flagged).toEqual(expected)
  })

  it.each<[SagaMode, SagaFailure, string]>([
    ['orchestration', 'courier', 'One compensation undoes'],
    ['choreography', 'courier', 'One compensation undoes'],
    ['orchestration', 'charge', '2 compensations undo'],
    ['choreography', 'charge', '2 compensations undo'],
  ])('counts one compensation per completed step (%s, %s)', (mode, failure, expected) => {
    expect(simulateSaga(mode, failure).summary).toContain(expected)
  })

  it.each(MODES)('retries a failed notification instead of compensating (%s)', (mode) => {
    const { messages, summary } = simulateSaga(mode, 'notify')
    expect(messages.some((m) => m.isCompensation)).toBe(false)
    expect(stateAfter(messages, messages.length).parcel).toBe('REROUTED')
    expect(summary).toMatch(/retried, not compensated/)
  })

  it('holds REROUTE_PENDING until the customer is notified when orchestrated', () => {
    const { messages, summary } = simulateSaga('orchestration', 'none')
    const notified = messages.findIndex((m) => m.name === 'CustomerNotified')
    expect(stateAfter(messages, 0)).toEqual(INITIAL_STATE)
    expect(stateAfter(messages, 1).parcel).toBe('REROUTE_PENDING')
    expect(stateAfter(messages, notified).parcel).toBe('REROUTE_PENDING')
    expect(stateAfter(messages, notified + 1).parcel).toBe('REROUTED')
    expect(summary).toMatch(/after the SMS/)
  })

  it('releases REROUTE_PENDING once the fee is charged when choreographed', () => {
    const { messages, summary } = simulateSaga('choreography', 'none')
    const charged = messages.findIndex((m) => m.name === 'FeeCharged')
    expect(stateAfter(messages, charged).parcel).toBe('REROUTE_PENDING')
    expect(stateAfter(messages, charged + 1).parcel).toBe('REROUTED')
    expect(summary).toMatch(/before the SMS/)
  })

  it.each(MODES)('answers Customer service when the parcel service marks the reroute done (%s)', (mode) => {
    const { messages } = simulateSaga(mode, 'none')
    const done = messages.findIndex((m) => m.effects.parcel === 'REROUTED')
    expect(stateAfter(messages, done).customer).not.toBe('Told: reroute confirmed')
    expect(stateAfter(messages, done + 1).customer).toBe('Told: reroute confirmed')
  })

  it('puts failure handling in the parcel service when orchestrated and in routing when choreographed', () => {
    expect(handlersOf('orchestration', 'parcel')).toContain('CourierUnavailable')
    expect(handlersOf('choreography', 'routing')).toEqual(
      expect.arrayContaining(['RerouteRequested', 'CourierAssignmentFailed', 'CourierReleased']),
    )
  })
})

describe('handler count shown under the saga', () => {
  // Counted by hand from the message tables in saga.ts, every failure path included.
  it.each<[SagaMode, number]>([
    ['orchestration', 16],
    ['choreography', 10],
  ])('totals %s handlers to %i', (mode, total) => {
    const { handlersByService } = simulateSaga(mode, 'none')
    expect(handlersByService.reduce((n, k) => n + k.handles.length, 0)).toBe(total)
  })
})
