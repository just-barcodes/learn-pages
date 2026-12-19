// Interaction B: crash point. The reader picks where a process dies; the result shows what the
// customer and the databases end up with, and the trace says why.
import { useMemo } from 'react'
import { Choice } from './Choice'
import {
  CRASH_PRESETS,
  productChecks,
  SIMPLIFIES,
  simulateCrash,
  stepsFor,
  withValidCrashPoint,
  type CrashConfig,
  type CrashResult,
  type ProductCheck,
  type StepId,
  type TraceKind,
} from './crash'
import { Interaction, PresetBar } from './Frame'
import { usePresetConfig } from './usePresetConfig'
import { DataTable } from '../Table'

const DEFAULT_CRASH_CONFIG = CRASH_PRESETS.find((p) => p.id === 'ack-after-work')!.config

const TRACE_MARK: Record<TraceKind, string> = {
  step: '',
  crash: 'crash',
  redelivery: 'again',
  skip: 'skipped',
  dropped: 'dropped',
  lost: 'lost',
}

const ON_OFF = [
  { value: 'off', label: 'Off' },
  { value: 'on', label: 'On' },
] as const

type Update = (patch: Partial<CrashConfig>) => void

function CrashControls({ config, update }: { config: CrashConfig; update: Update }) {
  return (
    <>
      <Choice
        legend="Producer"
        value={config.publish}
        onChange={(publish) => update({ publish })}
        options={[
          { value: 'dual', label: 'Dual write' },
          { value: 'outbox', label: 'Outbox' },
        ]}
      />
      <Choice
        legend="Notifications acknowledges"
        value={config.ack}
        onChange={(ack) => update({ ack })}
        options={[
          { value: 'on-receipt', label: 'On receipt' },
          { value: 'after-work', label: 'After the work' },
        ]}
      />
      <Choice
        legend="Inbox table"
        value={config.hasInbox ? 'on' : 'off'}
        onChange={(v) => update({ hasInbox: v === 'on' })}
        options={[...ON_OFF]}
      />
      <Choice
        legend="SMS idempotency key"
        value={config.hasSmsKey ? 'on' : 'off'}
        onChange={(v) => update({ hasSmsKey: v === 'on' })}
        options={[...ON_OFF]}
      />
    </>
  )
}

function CrashSteps({ config, update }: { config: CrashConfig; update: Update }) {
  const steps = stepsFor(config)
  const crashButton = (id: StepId | 'none', text: string, ariaLabel?: string) => (
    <button
      type="button"
      aria-pressed={config.crashAfter === id}
      aria-label={ariaLabel}
      onClick={() => update({ crashAfter: id })}
    >
      {text}
    </button>
  )
  return (
    <div className="crash-steps">
      {(['producer', 'consumer'] as const).map((side) => (
        <section key={side} aria-label={side === 'producer' ? 'Parcel service steps' : 'Notifications steps'}>
          <h4>{side === 'producer' ? 'Parcel service' : 'Notifications'}</h4>
          <ol>
            {steps
              .filter((s) => s.side === side)
              .map((s) => (
                <li key={s.id} className={config.crashAfter === s.id ? 'is-crash' : undefined}>
                  <span>{s.label}</span>
                  {crashButton(s.id, 'Crash after this', `Crash after this: ${s.label}`)}
                </li>
              ))}
          </ol>
        </section>
      ))}
      <p className="crash-none">{crashButton('none', 'No crash')}</p>
    </div>
  )
}

function Tally({ result }: { result: CrashResult }) {
  return (
    <div className="crash-result" aria-live="polite">
      <dl className="tally">
        <div>
          <dt>SMS the customer gets</dt>
          <dd className={result.sms === 1 ? undefined : 'is-bad'}>{result.sms}</dd>
        </div>
        <div>
          <dt>Notification rows</dt>
          <dd className={result.rows > 1 ? 'is-bad' : undefined}>{result.rows}</dd>
        </div>
        <div>
          <dt>Copies published</dt>
          <dd>{result.copies}</dd>
        </div>
        <div>
          <dt>Deliveries</dt>
          <dd>{result.deliveries}</dd>
        </div>
      </dl>
      <p className="verdict">{result.verdict}</p>
    </div>
  )
}

function Trace({ result }: { result: CrashResult }) {
  return (
    <details className="trace" open>
      <summary>What happened, step by step</summary>
      <ol>
        {result.trace.map((line, i) => (
          <li key={i} className={`trace--${line.kind}`}>
            {TRACE_MARK[line.kind] && <span className="trace-mark">{TRACE_MARK[line.kind]}</span>}
            {line.text}
          </li>
        ))}
      </ol>
    </details>
  )
}

function ProductChecks({ checks }: { checks: ProductCheck[] }) {
  return (
    <DataTable
      caption="Would a broker’s “exactly-once” feature change this run?"
      className="checks"
      columns={['Broker', 'Feature', 'Changes it', 'Why']}
      rows={checks.map((c) => ({
        key: c.product,
        header: c.product,
        cells: [c.feature, c.doesChangeOutcome ? '✓ yes' : '✗ no', c.why],
      }))}
    />
  )
}

/** The crash point, with the prediction the reader makes first. */
export function CrashPoint({ prediction }: { prediction: string }) {
  const { config, presetId, update, pickPreset, reset } = usePresetConfig(
    CRASH_PRESETS,
    DEFAULT_CRASH_CONFIG,
    withValidCrashPoint,
  )
  const result = useMemo(() => simulateCrash(config), [config])

  return (
    <Interaction label="Crash point" prediction={prediction} simplifies={SIMPLIFIES}>
      <div className="ctl">
        <PresetBar presets={CRASH_PRESETS} activeId={presetId} onPick={pickPreset} onReset={reset} />
        <CrashControls config={config} update={update} />
      </div>
      <CrashSteps config={config} update={update} />
      <Tally result={result} />
      <Trace result={result} />
      <ProductChecks checks={productChecks(config, result)} />
    </Interaction>
  )
}
