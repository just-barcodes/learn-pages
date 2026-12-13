/** The page's sections, in reading order. The id is the URL hash. */
export const SECTIONS = [
  { id: "process", title: "A container is a process" },
  { id: "run", title: "From docker run to a process" },
  { id: "kernel", title: "The kernel pieces" },
  { id: "images", title: "Images: what build, push and pull do" },
  { id: "tools", title: "Comparing the tools" },
  { id: "debug", title: "Debugging from the host" },
  { id: "pitfalls", title: "Common mistakes" },
  { id: "picture", title: "The whole stack in one picture" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/** Boxes of the stack beside the sections. The kernel is shared by both columns. */
export type StackBoxId =
  | "docker-cli"
  | "dockerd"
  | "containerd"
  | "shim"
  | "runc"
  | "podman"
  | "conmon"
  | "crun"
  | "kernel";

/** Anchors inside a section that a URL hash may point to, mapped to their section. */
const ANCHORS: Record<string, SectionId> = {
  "run-trace": "run",
  "run-spec": "run",
  "kernel-namespaces": "kernel",
  "kernel-cgroups": "kernel",
  "kernel-rootfs": "kernel",
  "kernel-privilege": "kernel",
  "kernel-dial": "kernel",
  "images-format": "images",
  "images-build": "images",
  "images-push-pull": "images",
  "images-rootfs": "images",
};

/** Resolves a URL hash (with or without #) to the section to show and the anchor to scroll to. */
export function resolveHash(hash: string): { section: SectionId; anchor: string | null } {
  const id = hash.replace(/^#/, "");
  const section = SECTIONS.find((s) => s.id === id);
  if (section) return { section: section.id, anchor: null };
  // Own keys only: a hash such as #constructor must not reach Object.prototype.
  const owner = Object.hasOwn(ANCHORS, id) ? ANCHORS[id] : undefined;
  if (owner) return { section: owner, anchor: id };
  return { section: "process", anchor: null };
}

/** The stack boxes each section is about. The run section lights the boxes acting in the current trace step instead. */
export const SECTION_BOXES: Record<SectionId, StackBoxId[]> = {
  process: ["shim", "kernel"],
  run: [],
  kernel: ["kernel"],
  images: ["dockerd", "containerd", "runc", "podman", "kernel"],
  tools: ["docker-cli", "dockerd", "containerd", "shim", "runc", "podman", "conmon", "crun"],
  debug: ["containerd", "shim", "conmon", "kernel"],
  pitfalls: [],
  picture: [
    "docker-cli",
    "dockerd",
    "containerd",
    "shim",
    "runc",
    "podman",
    "conmon",
    "crun",
    "kernel",
  ],
};

/** The section a click on a stack box opens. */
export const BOX_OPENS: Record<StackBoxId, SectionId> = {
  "docker-cli": "run",
  dockerd: "run",
  containerd: "images",
  shim: "run",
  runc: "run",
  podman: "tools",
  conmon: "tools",
  crun: "tools",
  kernel: "kernel",
};

export function neighbours(id: SectionId): { prev: SectionId | null; next: SectionId | null } {
  const i = SECTIONS.findIndex((s) => s.id === id);
  return {
    prev: i > 0 ? SECTIONS[i - 1].id : null,
    next: i < SECTIONS.length - 1 ? SECTIONS[i + 1].id : null,
  };
}

export function titleOf(id: SectionId): string {
  return SECTIONS.find((s) => s.id === id)?.title ?? "";
}
