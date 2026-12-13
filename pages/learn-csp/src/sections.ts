/** Sections in reading order. The ids are the URL fragments. */
export const SECTIONS = [
  { id: "model", title: "The mental model" },
  { id: "syntax", title: "Reading a policy" },
  { id: "playground", title: "Policy playground" },
  { id: "script-src", title: "script-src" },
  { id: "reporting", title: "Report-only and reporting" },
  { id: "rollout", title: "Rolling it out" },
  { id: "navigation", title: "frame-ancestors, base-uri, form-action" },
  { id: "trusted-types", title: "Trusted Types" },
  { id: "pitfalls", title: "Pitfalls" },
  { id: "this-page", title: "This page's own policy" },
  { id: "sources", title: "Sources" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/** Headings inside a section that other sections link to. */
export const SUBSECTION_ANCHORS = { strictDynamic: "strict-dynamic" } as const;

export type SubsectionAnchor = (typeof SUBSECTION_ANCHORS)[keyof typeof SUBSECTION_ANCHORS];

export function sectionNumber(id: SectionId): number {
  return SECTIONS.findIndex((s) => s.id === id) + 1;
}

export function sectionInfo(id: SectionId): (typeof SECTIONS)[number] {
  return SECTIONS[sectionNumber(id) - 1];
}
