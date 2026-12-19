// The parts every interaction shares: the figure with its prediction and simplification note,
// the preset bar, and the verdict read out when it changes.
import type { ReactNode } from 'react'

interface InteractionProps {
  label: string
  /** The question the reader answers before touching the controls. */
  prediction: ReactNode
  /** Where the model simplifies, as a sentence after “Simplified:”. */
  simplifies: string
  children: ReactNode
}

export function Interaction({ label, prediction, simplifies, children }: InteractionProps) {
  return (
    <figure className="interaction" aria-label={label}>
      <p className="predict">
        <strong>Predict first:</strong> {prediction}
      </p>
      {children}
      <figcaption className="simplify">Simplified: {simplifies}</figcaption>
    </figure>
  )
}

interface PresetBarProps<Id extends string> {
  presets: readonly { id: Id; label: string }[]
  activeId: Id | undefined
  onPick: (id: Id) => void
  onReset: () => void
}

export function PresetBar<Id extends string>({ presets, activeId, onPick, onReset }: PresetBarProps<Id>) {
  return (
    <fieldset className="ctl-presets">
      <legend className="visually-hidden">Presets</legend>
      {presets.map((p) => (
        <button key={p.id} type="button" aria-pressed={activeId === p.id} onClick={() => onPick(p.id)}>
          {p.label}
        </button>
      ))}
      <button type="button" className="ctl-reset" onClick={onReset}>
        Reset
      </button>
    </fieldset>
  )
}

/** The consequence in words, read out when it changes. */
export function VerdictLines({ lines }: { lines: readonly string[] }) {
  return (
    <div className="verdict" aria-live="polite">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  )
}
