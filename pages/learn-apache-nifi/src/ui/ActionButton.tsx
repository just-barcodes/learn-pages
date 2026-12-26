import type { ReactNode } from 'react'

/**
 * A button that can be off. It uses aria-disabled, not disabled, so keyboard focus stays on it when it
 * turns off (for example on the last step); `describedBy` points at the text that says why it is off.
 */
export function ActionButton({
  enabled,
  onClick,
  describedBy,
  children,
}: {
  enabled: boolean
  onClick: () => void
  describedBy?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-disabled={!enabled}
      aria-describedby={describedBy}
      onClick={() => {
        if (enabled) onClick()
      }}
    >
      {children}
    </button>
  )
}
