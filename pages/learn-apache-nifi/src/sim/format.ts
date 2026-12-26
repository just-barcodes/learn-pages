// Number, size and time formats shared by the simulations.

export const KB = 1024
export const MB = 1024 * KB
export const GB = 1024 * MB

/** A count with its noun: "1 file", "2 files". */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The form that agrees with a count: agree(1, 'waits', 'wait') is 'waits', agree(2, 'waits', 'wait') is 'wait'. */
export const agree = (n: number, one: string, many: string) => (n === 1 ? one : many)

export function fmtCount(n: number): string {
  return n.toLocaleString('en-US')
}

/** Binary units, as NiFi shows them. */
export function fmtBytes(n: number): string {
  if (n < KB) return `${n} bytes`
  const units: [number, string][] = [
    [GB, 'GB'],
    [MB, 'MB'],
    [KB, 'KB'],
  ]
  const [size, unit] = units.find(([u]) => n >= u)!
  const v = n / size
  return `${v >= 100 ? Math.round(v) : Number(v.toFixed(1))} ${unit}`
}

/** A clock reading: minutes since the start of a run as "9 h 30 min". */
export function fmtTime(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${h} h ${String(m).padStart(2, '0')} min`
}

/** A duration of whole hours: "1 hour", "4 hours". */
export function fmtHours(min: number): string {
  const h = min / 60
  return `${h} hour${h === 1 ? '' : 's'}`
}
