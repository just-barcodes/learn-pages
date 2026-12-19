import { useId } from 'react'
import { PRESETS, type ChannelConfig } from './channel'
import type { ChannelState } from './useChannel'

interface ChoiceProps<T extends string | number> {
  legend: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  /** When set, the group is disabled and this says why. */
  disabledWhy?: string
}

function Choice<T extends string | number>({ legend, value, options, onChange, disabledWhy }: ChoiceProps<T>) {
  const whyId = useId()
  const disabled = Boolean(disabledWhy)
  return (
    <fieldset className="ctl-choice">
      <legend className="ctl-legend">{legend}</legend>
      <span className="ctl-options">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={o.value === value}
            disabled={disabled}
            aria-describedby={disabled ? whyId : undefined}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </span>
      {disabled && (
        <span id={whyId} className="ctl-why">
          {disabledWhy}
        </span>
      )}
    </fieldset>
  )
}

const counts = [1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))

/** The scan channel's inputs. Every direction uses it and styles it under its own root class. */
export function ChannelControls({ state }: { state: ChannelState }) {
  const { config, update, preset, choose, reset } = state
  const logOnlyReason = config.channel === 'log' ? undefined : 'Log only'
  const set =
    <K extends keyof ChannelConfig>(key: K) =>
    (value: ChannelConfig[K]) =>
      update({ [key]: value })

  return (
    <div className="ctl">
      <fieldset className="ctl-presets">
        <legend className="visually-hidden">Presets</legend>
        {PRESETS.map((p) => (
          <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => choose(p.config)}>
            {p.label}
          </button>
        ))}
        <button type="button" className="ctl-reset" onClick={reset}>
          Reset
        </button>
      </fieldset>
      <Choice
        legend="Channel"
        value={config.channel}
        onChange={set('channel')}
        options={[
          { value: 'log', label: 'Log' },
          { value: 'queue', label: 'Queue' },
          { value: 'pubsub', label: 'Pub/sub, no storage' },
        ]}
      />
      <Choice legend="Notification instances" value={config.consumers} onChange={set('consumers')} options={counts} />
      <Choice
        legend="Partitions"
        value={config.partitions}
        onChange={set('partitions')}
        options={counts}
        disabledWhy={logOnlyReason}
      />
      <Choice
        legend="Partition key"
        value={config.key}
        onChange={set('key')}
        disabledWhy={logOnlyReason}
        options={[
          { value: 'parcel', label: 'parcelId' },
          { value: 'depot', label: 'depotId' },
          { value: 'none', label: 'none' },
        ]}
      />
      <Choice
        legend="Group type on the log"
        value={config.groupMode}
        onChange={set('groupMode')}
        disabledWhy={logOnlyReason}
        options={[
          { value: 'group', label: 'Consumer group' },
          { value: 'share', label: 'Share group' },
        ]}
      />
      <Choice
        legend="Data team"
        value={config.dataTeam}
        onChange={set('dataTeam')}
        options={[
          { value: 'none', label: 'Not reading' },
          { value: 'live', label: 'Reads live' },
          { value: 'late', label: 'Joins a day late' },
        ]}
      />
      <Choice
        legend="Poison scan"
        value={config.poison}
        onChange={set('poison')}
        options={[
          { value: 'off', label: 'None' },
          { value: 'retry', label: 'Retry forever' },
          { value: 'dlq', label: 'Retry, then dead-letter' },
        ]}
      />
    </div>
  )
}

/** The consequence in words, read out when it changes. */
export function Verdict({ state, className }: { state: ChannelState; className?: string }) {
  return (
    <div className={className ?? 'verdict'} aria-live="polite">
      {state.result.verdict.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  )
}
