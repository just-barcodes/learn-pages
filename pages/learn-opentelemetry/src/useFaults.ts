import { useState } from 'react'
import { noFaults, type Faults } from './trace'

/** Toggle state for the trace builder sketch. */
export function useFaults() {
  const [faults, setFaults] = useState<Faults>(noFaults)
  const toggle = (key: keyof Faults) => setFaults((f) => ({ ...f, [key]: !f[key] }))
  return { faults, toggle }
}
