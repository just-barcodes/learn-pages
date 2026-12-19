import { useMemo, useState } from 'react'
import { PRESETS, simulate, type ChannelConfig, type PresetId } from './channel'

const sameConfig = (a: ChannelConfig, b: ChannelConfig) =>
  (Object.keys(a) as (keyof ChannelConfig)[]).every((k) => a[k] === b[k])

/** State for the scan channel, starting from a preset: the config, its simulated result, and the preset that matches. */
export function useChannel(initialPreset: PresetId = 'normal') {
  const start = PRESETS.find((p) => p.id === initialPreset)?.config ?? PRESETS[0].config
  const [config, setConfig] = useState<ChannelConfig>(start)
  const result = useMemo(() => simulate(config), [config])
  const preset = PRESETS.find((p) => sameConfig(p.config, config))?.id
  const update = (patch: Partial<ChannelConfig>) => setConfig((c) => ({ ...c, ...patch }))
  const reset = () => setConfig(start)
  return { config, result, preset, update, reset, choose: setConfig }
}

export type ChannelState = ReturnType<typeof useChannel>
