import { useState } from 'react'

export interface Preset<T, Id extends string> {
  id: Id
  label: string
  /** The fields the preset sets; fields it leaves out keep their current value. */
  config: Partial<T>
}

/** True when every field the preset sets has that value in the config. */
export function matchesPreset<T extends object>(preset: Partial<T>, config: T): boolean {
  return (Object.keys(preset) as (keyof T)[]).every((k) => preset[k] === config[k])
}

/**
 * Config state for an interaction: the current config, the preset it matches, and updates.
 * `normalize` keeps a rule that ties fields together, applied after every change.
 */
export function usePresetConfig<T extends object, Id extends string>(
  presets: readonly Preset<T, Id>[],
  initialConfig: T,
  normalize: (config: T) => T = (config) => config,
) {
  const [config, setConfig] = useState<T>(initialConfig)
  const update = (patch: Partial<T>) => setConfig((c) => normalize({ ...c, ...patch }))
  const pickPreset = (id: Id) => {
    const preset = presets.find((p) => p.id === id)
    if (preset) update(preset.config)
  }
  const reset = () => setConfig(normalize(initialConfig))
  const presetId = presets.find((p) => matchesPreset(p.config, config))?.id
  return { config, presetId, update, pickPreset, reset }
}
