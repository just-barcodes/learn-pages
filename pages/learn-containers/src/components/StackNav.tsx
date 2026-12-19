import type { Mechanism } from "../logic/isolation";
import { BOX_OPENS, type StackBoxId } from "../logic/sections";

interface Box {
  id: StackBoxId;
  name: string;
  role: string;
  /** Grid placement: column 1 is Docker, column 2 is Podman. */
  col: 1 | 2;
  row: number;
}

const BOXES: Box[] = [
  { id: "docker-cli", name: "docker CLI", role: "HTTP client for the Engine API", col: 1, row: 1 },
  { id: "dockerd", name: "dockerd", role: "API, networks, volumes, builds", col: 1, row: 2 },
  { id: "containerd", name: "containerd", role: "images, snapshots, tasks", col: 1, row: 3 },
  { id: "shim", name: "containerd-shim-runc-v2", role: "parent of the container", col: 1, row: 4 },
  { id: "runc", name: "runc", role: "creates the container, exits", col: 1, row: 5 },
  { id: "podman", name: "podman", role: "CLI and engine in one", col: 2, row: 1 },
  { id: "conmon", name: "conmon", role: "parent of the container", col: 2, row: 4 },
  { id: "crun", name: "crun", role: "creates the container, exits", col: 2, row: 5 },
];

const MECHANISMS: { id: Mechanism; label: string }[] = [
  { id: "namespaces", label: "namespaces" },
  { id: "cgroups", label: "cgroups" },
  { id: "overlayfs", label: "overlayfs" },
  { id: "capabilities", label: "capabilities" },
  { id: "seccomp", label: "seccomp" },
  { id: "lsm", label: "AppArmor/SELinux" },
  { id: "userns", label: "user namespaces" },
];

interface Props {
  litBoxes: StackBoxId[];
  /** In the run trace the lit boxes act in the current step; elsewhere the section covers them. */
  mode: "trace" | "section";
  /** Mechanisms the isolation dial has changed. */
  changedMechanisms: Set<Mechanism>;
}

/** The stack from CLI to kernel. Each box opens the section about it. */
export function StackNav({ litBoxes, mode, changedMechanisms }: Props) {
  const litLabel = mode === "trace" ? " (acts in this step)" : " (covered in this section)";
  const box = (b: Box) => {
    const isLit = litBoxes.includes(b.id);
    return (
      <a
        key={b.id}
        href={`#${BOX_OPENS[b.id]}`}
        className={`box box-${b.id}${isLit ? " is-lit" : ""}`}
        style={{ gridColumn: b.col + 1, gridRow: b.row + 1 }}
      >
        <span className="box-name">{b.name}</span>
        <span className="box-role">{b.role}</span>
        {isLit && <span className="visually-hidden">{litLabel}</span>}
      </a>
    );
  };
  const isKernelLit = litBoxes.includes("kernel");
  return (
    <nav className="stack" aria-label="The stack from CLI to kernel">
      <span className="stack-col" style={{ gridColumn: 2, gridRow: 1 }}>
        Docker
      </span>
      <span className="stack-col" style={{ gridColumn: 3, gridRow: 1 }}>
        Podman
      </span>
      {BOXES.map(box)}
      <span className="stack-gap" style={{ gridColumn: 3, gridRow: "3 / span 2" }}>
        no daemon
      </span>
      <a
        href={`#${BOX_OPENS.kernel}`}
        className={`box box-kernel${isKernelLit ? " is-lit" : ""}`}
        style={{ gridColumn: "2 / span 2", gridRow: 8 }}
      >
        <span className="box-name">Linux kernel</span>
        <span className="box-mechs">
          {MECHANISMS.map((m) => {
            const isChanged = changedMechanisms.has(m.id);
            return (
              <span key={m.id} className={isChanged ? "mech is-changed" : "mech"}>
                {m.label}
                {isChanged && <span className="visually-hidden"> (changed by the dial)</span>}
              </span>
            );
          })}
        </span>
        {isKernelLit && <span className="visually-hidden">{litLabel}</span>}
      </a>
      <span className="stack-axis" style={{ gridColumn: 1, gridRow: "2 / span 5" }}>
        user space
      </span>
      <span className="stack-axis" style={{ gridColumn: 1, gridRow: 8 }}>
        kernel
      </span>
    </nav>
  );
}
