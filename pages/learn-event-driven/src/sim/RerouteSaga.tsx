// Interaction C: the reroute saga, stepped one message at a time.
import { useMemo, useState } from 'react'
import { Choice } from './Choice'
import { Interaction, PresetBar } from './Frame'
import {
  SAGA_PRESETS,
  SERVICES,
  SIMPLIFIES,
  simulateSaga,
  stateAfter,
  type SagaFailure,
  type SagaMode,
  type ServiceId,
} from './saga'
import { usePresetConfig } from './usePresetConfig'
import { DataTable } from '../Table'

const DEFAULT_SAGA_RUN: { mode: SagaMode; failure: SagaFailure } = { mode: 'orchestration', failure: 'courier' }

const serviceLabel = (id: ServiceId) => SERVICES.find((s) => s.id === id)!.label

/**
 * A stepper button that stays focusable at the ends of the run, so a keyboard user who reaches
 * the end keeps their place; it only announces itself as unavailable.
 */
function StepButton({
  isAvailable,
  onClick,
  children,
}: {
  isAvailable: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button type="button" aria-disabled={!isAvailable} onClick={() => isAvailable && onClick()}>
      {children}
    </button>
  )
}

/** The reroute saga, with the prediction the reader makes first. */
export function RerouteSaga({ prediction }: { prediction: string }) {
  const { config, presetId, update, pickPreset, reset } = usePresetConfig(SAGA_PRESETS, DEFAULT_SAGA_RUN)
  const result = useMemo(() => simulateSaga(config.mode, config.failure), [config])
  const handlerCount = result.handlersByService.reduce((n, k) => n + k.handles.length, 0)
  const messageCount = result.messages.length
  // null means "show the whole run".
  const [shownCount, setShownCount] = useState<number | null>(null)
  const shown = shownCount ?? messageCount
  const state = stateAfter(result.messages, shown)
  const current = shown > 0 ? result.messages[shown - 1] : undefined
  const changedServiceIds = new Set(Object.keys(current?.effects ?? {}))
  // Every change of input starts the run over, fully shown.
  const restart =
    <A extends unknown[]>(change: (...args: A) => void) =>
    (...args: A) => {
      change(...args)
      setShownCount(null)
    }

  return (
    <Interaction label="Reroute saga" prediction={prediction} simplifies={SIMPLIFIES}>
      <div className="ctl">
        <PresetBar presets={SAGA_PRESETS} activeId={presetId} onPick={restart(pickPreset)} onReset={restart(reset)} />
        <Choice
          legend="Coordination"
          value={config.mode}
          onChange={restart((mode: SagaMode) => update({ mode }))}
          options={[
            { value: 'choreography', label: 'Choreography' },
            { value: 'orchestration', label: 'Orchestration' },
          ]}
        />
        <Choice
          legend="Step that fails"
          value={config.failure}
          onChange={restart((failure: SagaFailure) => update({ failure }))}
          options={[
            { value: 'none', label: 'None' },
            { value: 'courier', label: 'Assign courier' },
            { value: 'charge', label: 'Charge fee' },
            { value: 'notify', label: 'Notify customer' },
          ]}
        />
      </div>

      <div className="stepper">
        <StepButton isAvailable={shown > 0} onClick={() => setShownCount(shown - 1)}>
          Back
        </StepButton>
        <StepButton isAvailable={shown < messageCount} onClick={() => setShownCount(shown + 1)}>
          Next
        </StepButton>
        <StepButton isAvailable={shown < messageCount} onClick={() => setShownCount(null)}>
          Show all
        </StepButton>
        <span aria-live="polite">
          Message {shown} of {messageCount}
        </span>
      </div>

      <div className="saga-grid">
        <DataTable
          caption={shown === 0 ? 'State before any message' : `State after message ${shown}`}
          label="State of each service"
          className="saga-state"
          rows={SERVICES.map((s) => ({
            key: s.id,
            className: changedServiceIds.has(s.id) ? 'is-changed' : undefined,
            header: s.label,
            cells: [
              <>
                {state[s.id]}
                {changedServiceIds.has(s.id) && <span className="visually-hidden"> (changed)</span>}
              </>,
            ],
          }))}
        />

        <ol className="messages" aria-label="Messages sent so far">
          {result.messages.slice(0, shown).map((m, i) => (
            <li key={i} className={`message message--${m.kind}${m.isCompensation ? ' is-compensation' : ''}`}>
              <span className="kind-tag">{m.kind}</span>
              <code>{m.name}</code>
              <span className="route">
                {serviceLabel(m.from)} →{' '}
                {m.to.length > 0 ? m.to.map(serviceLabel).join(', ') : 'no subscriber in this flow'}
              </span>
              <span className="note">{m.note}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="saga-facts" aria-live="polite">
        {shown === messageCount && <p className="verdict">{result.summary}</p>}
        <p>
          <strong>Where saga state lives:</strong> {result.sagaStateLocation}
        </p>
      </div>
      <DataTable
        caption={`Messages each service must handle for this flow, all failure paths included (${handlerCount} handlers)`}
        label="Messages each service must handle"
        className="knows"
        rows={result.handlersByService.map((k) => ({
          key: k.service,
          header: serviceLabel(k.service),
          cells: [
            k.handles.map((h, i) => (
              <span key={h}>
                {i > 0 && ', '}
                <code>{h}</code>
              </span>
            )),
          ],
        }))}
      />
    </Interaction>
  )
}
