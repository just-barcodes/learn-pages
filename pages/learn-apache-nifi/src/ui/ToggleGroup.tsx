import type { ReactNode } from 'react'

export interface ToggleOption<T> {
  value: T
  label: ReactNode
  /** Accessible name, when the visible label alone is too short to say what the button sets. */
  name?: string
}

/** A row of buttons of which one is pressed: the control for one setting of a simulation. */
export function ToggleGroup<T>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: ReactNode
  options: ToggleOption<T>[]
  value: T | null
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="ctl-group">
      <legend>{legend}</legend>
      <div className="ctl-buttons">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-label={o.name}
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
