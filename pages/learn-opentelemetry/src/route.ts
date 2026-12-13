/** Section ids in reading order. The first is shown for an empty or unknown hash. */
export const SECTION_IDS = [
  "request",
  "before",
  "sdk",
  "context",
  "otlp",
  "sampling",
  "collector",
  "signals",
  "missing",
  "pitfalls",
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

/** Reads `#<section id>`; anything else falls back to the first section. */
export function sectionFromHash(hash: string): SectionId {
  const id = hash.replace(/^#\/?/, "");
  return SECTION_IDS.find((s) => s === id) ?? SECTION_IDS[0];
}
