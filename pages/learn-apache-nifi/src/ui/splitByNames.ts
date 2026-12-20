const escapeRegExp = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Splits a sentence around whole-word matches of the names: matched names are at the odd indexes. */
export function splitByNames(text: string, names: readonly string[]): string[] {
  if (names.length === 0) return [text]
  // One capture group, so split keeps each match at an odd index.
  return text.split(new RegExp(`\\b(${names.map(escapeRegExp).join('|')})\\b`))
}
