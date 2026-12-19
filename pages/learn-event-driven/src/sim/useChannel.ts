import { useMemo } from 'react'
import { CHANNEL_PRESETS, simulateChannel, type ChannelPresetId } from './channel'
import { usePresetConfig } from './usePresetConfig'

/** State for the scan channel, starting from a preset: the config, its simulated result, and the preset that matches. */
export function useChannel(initialPreset: ChannelPresetId = 'normal') {
  const start = (CHANNEL_PRESETS.find((p) => p.id === initialPreset) ?? CHANNEL_PRESETS[0]).config
  const state = usePresetConfig(CHANNEL_PRESETS, start)
  const result = useMemo(() => simulateChannel(state.config), [state.config])
  return { ...state, result }
}

export type ChannelState = ReturnType<typeof useChannel>
