import { scanOf } from './channel'

const PARCEL_ID_PREFIX = 'P-'

/** Short label for a scan: parcel, scan number, depot. */
export function scanLabel(seq: number) {
  const s = scanOf(seq)
  return `${s.parcel} #${s.scanNumber} ${s.depot}`
}

/** CSS classes that colour a scan by its parcel, e.g. `parcel--4711`. */
export function parcelClass(seq: number) {
  return `parcel parcel--${scanOf(seq).parcel.slice(PARCEL_ID_PREFIX.length)}`
}
