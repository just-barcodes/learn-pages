import { navItems } from '../data/cors'

const validIds = new Set(navItems.map((n) => n.id))
const FIRST_SECTION = navItems[0].id

/** The section a URL hash points to, falling back to the first section. */
export function sectionFromHash(hash: string): string {
  const id = hash.replace(/^#/, '')
  return validIds.has(id) ? id : FIRST_SECTION
}
