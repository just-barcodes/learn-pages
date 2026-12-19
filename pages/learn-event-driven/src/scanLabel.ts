import { SCANS } from './channel'

/** Short label for a scan: parcel, scan number, depot. */
export function scanLabel(seq: number) {
  const s = SCANS[seq]
  return `${s.parcel} #${s.step} ${s.depot}`
}

export function parcelClass(seq: number) {
  return `parcel parcel--${SCANS[seq].parcel.slice(2)}`
}
