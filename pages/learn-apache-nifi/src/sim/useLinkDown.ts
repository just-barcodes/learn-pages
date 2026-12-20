import { useState } from 'react'
import { changedQueues, explain, type Action } from './explain'
import {
  presetById,
  restart,
  runPreset,
  step,
  type Config,
  type ConnId,
  type Entry,
  type PresetId,
  type State,
} from './linkdown'

export interface LinkDownModel {
  config: Config
  state: State
  /** The preset whose end state is shown; null once the reader steps, undoes, restarts or changes a setting. */
  preset: PresetId | null
  canUndo: boolean
  /** What the last action did, in plain sentences. */
  explanation: string[]
  /** Change in FlowFile count per connection from the last action. */
  changed: Partial<Record<ConnId, number>>
  setConfig: (c: Partial<Config>) => void
  load: (id: PresetId) => void
  forward: (steps: number) => void
  undo: () => void
  restartNifi: () => void
}

interface LinkDownHistory {
  history: Entry[]
  preset: PresetId | null
  explanation: string[]
  changed: Partial<Record<ConnId, number>>
}

const last = (h: Entry[]) => h[h.length - 1]

/** Undo goes back at most this many actions, so a long session does not keep every state in memory. */
export const MAX_HISTORY = 500

function fromPreset(id: PresetId): LinkDownHistory {
  const p = presetById(id)
  const history = runPreset(p)
  return {
    history,
    preset: id,
    explanation: explain({ kind: 'preset', id, warmup: p.warmup }, [], history),
    changed: changedQueues(history[Math.max(0, p.warmup)].state, last(history).state),
  }
}

/** Records an action: its history (capped), its explanation and the queues it changed. */
function recordAction(
  sim: LinkDownHistory,
  action: Action,
  history: Entry[],
  preset: PresetId | null,
): LinkDownHistory {
  return {
    history: history.slice(-MAX_HISTORY),
    preset,
    explanation: explain(action, sim.history, history),
    changed: action.kind === 'settings' ? {} : changedQueues(last(sim.history).state, last(history).state),
  }
}

/** The simulation's history. Each entry keeps the settings it is shown with, so Undo restores both. */
export function useLinkDown(initial: PresetId): LinkDownModel {
  const [sim, setSim] = useState<LinkDownHistory>(() => fromPreset(initial))
  const { state, config } = last(sim.history)

  return {
    config,
    state,
    preset: sim.preset,
    canUndo: sim.history.length > 1,
    explanation: sim.explanation,
    changed: sim.changed,
    setConfig: (c) =>
      setSim((s) => {
        const shown = last(s.history)
        const next = { ...shown.config, ...c }
        // A click on the setting that is already selected changes nothing.
        if ((Object.keys(c) as (keyof Config)[]).every((k) => shown.config[k] === next[k])) return s
        // The new settings apply to the shown state and to every step after it.
        const history = [...s.history.slice(0, -1), { ...shown, config: next }]
        return recordAction(s, { kind: 'settings', before: shown.config }, history, null)
      }),
    load: (id) => setSim(fromPreset(id)),
    forward: (steps) =>
      setSim((s) => {
        const shown = last(s.history)
        const added: Entry[] = []
        let current = shown.state
        for (let i = 0; i < steps; i++) {
          current = step(current, shown.config)
          added.push({ state: current, config: shown.config })
        }
        return recordAction(s, { kind: 'forward', steps }, [...s.history, ...added], null)
      }),
    undo: () =>
      setSim((s) => (s.history.length > 1 ? recordAction(s, { kind: 'undo' }, s.history.slice(0, -1), null) : s)),
    restartNifi: () =>
      setSim((s) => {
        const shown = last(s.history)
        return recordAction(s, { kind: 'restart' }, [...s.history, { ...shown, state: restart(shown.state) }], null)
      }),
  }
}
