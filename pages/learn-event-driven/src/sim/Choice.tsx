import { useId } from 'react'

interface ChoiceProps<T extends string | number> {
  legend: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  /** When set, the group is disabled and this says why. */
  disabledWhy?: string
}

/** A labelled group of toggle buttons; exactly one is pressed. */
export function Choice<T extends string | number>({ legend, value, options, onChange, disabledWhy }: ChoiceProps<T>) {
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
