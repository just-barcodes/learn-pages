import { CHANNEL_PRESETS, type ChannelConfig } from './channel'
import { PresetBar } from './Frame'
import type { ChannelState } from './useChannel'
import { Choice } from './Choice'

const countOptions = [1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))

/** The scan channel's inputs. */
export function ChannelControls({ state }: { state: ChannelState }) {
  const { config, update, presetId, pickPreset, reset } = state
  const logOnlyReason = config.channel === 'log' ? undefined : 'Log only'
  const set =
    <K extends keyof ChannelConfig>(key: K) =>
    (value: ChannelConfig[K]) =>
      update({ [key]: value })

  return (
    <div className="ctl">
      <PresetBar presets={CHANNEL_PRESETS} activeId={presetId} onPick={pickPreset} onReset={reset} />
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
      <Choice
        legend="Notification instances"
        value={config.consumerCount}
        onChange={set('consumerCount')}
        options={countOptions}
      />
      <Choice
        legend="Partitions"
        value={config.partitionCount}
        onChange={set('partitionCount')}
        options={countOptions}
        disabledWhy={logOnlyReason}
      />
      <Choice
        legend="Partition key"
        value={config.keyBy}
        onChange={set('keyBy')}
        disabledWhy={logOnlyReason}
        options={[
          { value: 'parcel', label: 'parcelId' },
          { value: 'depot', label: 'depot' },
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
