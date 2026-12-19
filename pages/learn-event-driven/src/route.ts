/** Decodes a percent-encoded anchor; a malformed one is used as written. */
function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

export interface Route {
  /** A section id; the first section when the hash names none. */
  sectionId: string
  /** An element id inside the section to scroll to, or null for the top. */
  anchor: string | null
}

/** Reads `#/<section>` or `#/<section>/<anchor>`. An unknown section falls back to the first. */
export function parseRoute(hash: string, sectionIds: readonly string[]): Route {
  const [first = '', ...rest] = hash.replace(/^#\/?/, '').split('/')
  const isKnown = sectionIds.includes(first)
  return {
    sectionId: isKnown ? first : sectionIds[0],
    anchor: isKnown && rest.length > 0 && rest[0] !== '' ? safeDecode(rest.join('/')) : null,
  }
}
