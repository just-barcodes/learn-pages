import { useState } from 'react'
import { presetById, restart, runPreset, step, type Config, type Entry, type PresetId, type State } from './flow'

export interface LinkDown {
  config: Config
  state: State
  preset: PresetId | null
  canBack: boolean
  /** Shown after a restart until the next step. */
  restarted: boolean
  setConfig: (c: Partial<Config>) => void
  load: (id: PresetId) => void
  forward: (steps: number) => void
  back: () => void
  restartNifi: () => void
}

/** The simulation's history. Each entry keeps the settings it is shown with, so Back restores both. */
export function useLinkDown(initial: PresetId): LinkDown {
  const [history, setHistory] = useState<Entry[]>(() => runPreset(presetById(initial)))
  const [preset, setPreset] = useState<PresetId | null>(initial)
  const [restarted, setRestarted] = useState(false)
  const { state, config } = history[history.length - 1]

  return {
    config,
    state,
    preset,
    canBack: history.length > 1,
    restarted,
    setConfig: (c) => {
      // The new settings apply to the shown state and to every step after it.
      setHistory((h) => [...h.slice(0, -1), { ...h[h.length - 1], config: { ...h[h.length - 1].config, ...c } }])
      setPreset(null)
    },
    load: (id) => {
      setHistory(runPreset(presetById(id)))
      setPreset(id)
      setRestarted(false)
    },
    forward: (steps) => {
      setHistory((h) => {
        const { config: cfg } = h[h.length - 1]
        const added: Entry[] = []
        let current = h[h.length - 1].state
        for (let i = 0; i < steps; i++) {
          current = step(current, cfg)
          added.push({ state: current, config: cfg })
        }
        return [...h, ...added]
      })
      setRestarted(false)
    },
    back: () => {
      setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h))
      // The shown state may no longer be the preset's situation.
      setPreset(null)
      setRestarted(false)
    },
    restartNifi: () => {
      setHistory((h) => [...h, { ...h[h.length - 1], state: restart(h[h.length - 1].state) }])
      setRestarted(true)
    },
  }
}
