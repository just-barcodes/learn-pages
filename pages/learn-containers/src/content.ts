// Shared mockup content. Every direction draws the same opening, goals and sections,
// so the directions differ only in look and flow. Terminal and Stack also sketch the run trace;
// Manual sketches the isolation dial.

export const TITLE = "Containers under the hood";

export const EXAMPLE = "docker run -d --memory 256m -p 8080:80 nginx:1.27";

export const MENTAL_MODEL =
  "A container is an ordinary Linux process. The kernel gives it a restricted view, a budget, a root file system stacked from image layers and fewer powers. runc sets that up and exits; everything above it manages images, lifecycle and APIs.";

export const AUDIENCE = "Developers who use Docker, Podman or Kubernetes every day.";

export const OUT_OF_SCOPE =
  "Kubernetes orchestration, Windows containers, VM-based runtimes (Kata, gVisor), networking beyond one veth pair.";

export const GOALS = [
  "Trace docker run and podman run from the CLI down to the system calls, and say which component owns each step.",
  "Explain each kernel mechanism a container is made of, and predict what breaks when one is missing or loosened.",
  "Explain what build, push and pull actually move: layers, cache keys, manifests, digests.",
  "Choose between Docker, Podman, containerd and CRI-O from their architecture.",
  "Debug a container from the host: find its process, enter its namespaces, read its cgroup limits.",
  "Explain the whole stack with one diagram from CLI to kernel.",
];

export type SectionId =
  "process" | "run" | "kernel" | "images" | "tools" | "debug" | "pitfalls" | "picture";

export interface Section {
  id: SectionId;
  title: string;
  /** Which of GOALS this section serves, as a label such as "Goals 2, 5". */
  goalRefs: string;
  blurb: string;
}

export const SECTIONS: Section[] = [
  {
    id: "process",
    title: "It's just a process",
    goalRefs: "Goals 2, 5",
    blurb:
      "Start nginx, then find it from the host with ps: a normal PID on the host's kernel. Everything that makes it a container is the view and the limits the kernel puts on that process.",
  },
  {
    id: "run",
    title: "From docker run to a process",
    goalRefs: "Goal 1",
    blurb:
      "CLI, dockerd, containerd, the shim, runc, then clone, pivot_root and execve. Who owns each step, what exits and what stays, and config.json as the contract between them.",
  },
  {
    id: "kernel",
    title: "The kernel pieces",
    goalRefs: "Goal 2",
    blurb:
      "Namespaces, cgroups v2, the overlay root file system, and privilege (capabilities, seccomp, AppArmor or SELinux). Each with what breaks when it is loosened.",
  },
  {
    id: "images",
    title: "Images: what build, push and pull do",
    goalRefs: "Goal 3",
    blurb:
      "An image is tarballs plus a JSON config, addressed by digest. BuildKit runs each step in a container and snapshots it. Push and pull move only the blobs the other side lacks.",
  },
  {
    id: "tools",
    title: "Same kernel, different tools",
    goalRefs: "Goal 4",
    blurb:
      "Docker Engine, Docker Desktop's Linux VM, daemonless Podman, containerd with nerdctl, CRI-O for Kubernetes. One table: daemon, rootless, build, CRI.",
  },
  {
    id: "debug",
    title: "Debugging from the host",
    goalRefs: "Goal 5",
    blurb:
      "Find the PID, nsenter into its namespaces, read memory.max and memory.events for OOM kills, check /proc/<pid>/status and the overlay mount.",
  },
  {
    id: "pitfalls",
    title: "Common mistakes",
    goalRefs: "Goals 1 to 5",
    blurb: "Misconceptions about containers, each answered by a mechanism from the sections above.",
  },
  {
    id: "picture",
    title: "The whole stack in one picture",
    goalRefs: "Goal 6",
    blurb:
      "One diagram from CLI to kernel with every box from the page, for Docker and for Podman.",
  },
];

export type Tool = "docker" | "podman";
export const TOOLS: Tool[] = ["docker", "podman"];

/** Which box in the Stack direction acts in a trace step. "kernel" is a box, never an actor. */
export type LayerId = "cli" | "engine" | "containerd" | "shim" | "runc" | "kernel";

export interface TraceStep {
  actor: string;
  layer: LayerId;
  action: string;
  stateAfter: string;
}

// Both traces are simplified and not yet checked against runc, crun, containerd, Docker Engine and
// Podman: some calls are folded into one step. Networking (the veth pair, -p) is left out of both.
// The Docker trace is rootful, the Podman trace rootless. Each step names the component that acts;
// "runc init" is runc's child that becomes the container. The kernel is never an actor. In the Docker
// trace only the runtime steps call into it; in the rootless Podman trace podman itself also does
// (user namespace, image mount).
export const DOCKER_TRACE: TraceStep[] = [
  {
    actor: "docker CLI",
    layer: "cli",
    action: "POST /containers/create, then /start",
    stateAfter: "dockerd has the request",
  },
  {
    actor: "dockerd",
    layer: "engine",
    action: "containerd gRPC: Containers.Create, Tasks.Create",
    stateAfter: "containerd has the OCI spec and the image snapshot",
  },
  {
    actor: "containerd",
    layer: "containerd",
    action: "write the bundle, start containerd-shim-runc-v2",
    stateAfter: "config.json written; shim running, owns stdio",
  },
  {
    actor: "shim",
    layer: "shim",
    action: "runc create --bundle …",
    stateAfter: "config.json read",
  },
  {
    actor: "runc",
    layer: "runc",
    action: "clone(CLONE_NEWPID | CLONE_NEWNS | …) → runc init",
    stateAfter: "new namespaces",
  },
  {
    actor: "runc init",
    layer: "runc",
    action: "cgroup, mounts, pivot_root, caps, seccomp",
    stateAfter: "isolated; waits before exec",
  },
  {
    actor: "runc",
    layer: "runc",
    action: "runc create exits",
    stateAfter: "container created, not started; runc init still waits",
  },
  {
    actor: "dockerd",
    layer: "engine",
    action: "containerd gRPC: Tasks.Start",
    stateAfter: "start requested",
  },
  {
    actor: "containerd",
    layer: "containerd",
    action: "Tasks.Start → shim",
    stateAfter: "shim told to start",
  },
  {
    actor: "shim",
    layer: "shim",
    action: "runc start",
    stateAfter: "start signal sent to runc init",
  },
  {
    actor: "runc init",
    layer: "runc",
    action: 'execve("/docker-entrypoint.sh")',
    stateAfter: "entrypoint is PID 1; it execs nginx",
  },
  {
    actor: "shim",
    layer: "shim",
    action: "stays as parent",
    stateAfter: "with live-restore, dockerd can restart without stopping it",
  },
];

export const PODMAN_TRACE: TraceStep[] = [
  {
    actor: "podman",
    layer: "cli",
    action: "rootless: create a user namespace, re-exec inside it",
    stateAfter: 'podman is "root" in its own user namespace',
  },
  {
    actor: "podman",
    layer: "cli",
    action: "mount the image, write the bundle",
    stateAfter: "rootfs and config.json ready",
  },
  {
    actor: "podman",
    layer: "cli",
    action: "fork/exec conmon",
    stateAfter: "conmon running, owns stdio",
  },
  {
    actor: "conmon",
    layer: "shim",
    action: "crun create (or runc)",
    stateAfter: "config.json read",
  },
  {
    actor: "crun",
    layer: "runc",
    action: "clone(CLONE_NEWPID | CLONE_NEWNS | …)",
    stateAfter: "new namespaces",
  },
  {
    actor: "crun",
    layer: "runc",
    action: "cgroup, mounts, pivot_root, caps, seccomp",
    stateAfter: "isolated, not yet started",
  },
  { actor: "podman", layer: "cli", action: "crun start", stateAfter: "start signal sent" },
  {
    actor: "crun",
    layer: "runc",
    action: 'execve("/docker-entrypoint.sh")',
    stateAfter: "entrypoint is PID 1; it execs nginx",
  },
  {
    actor: "podman",
    layer: "cli",
    action: "exits",
    stateAfter: "no long-lived Podman daemon; conmon is the parent",
  },
];

export interface Switch {
  id: string;
  flag: string;
  label: string;
}

export const SWITCHES: Switch[] = [
  { id: "pid", flag: "--pid=host", label: "Share host PID namespace" },
  { id: "net", flag: "--network=host", label: "Share host network" },
  { id: "nomem", flag: "no --memory", label: "Drop the memory limit" },
  { id: "priv", flag: "--privileged", label: "Privileged" },
];

export function probe(loosened: Partial<Record<string, boolean>>): { cmd: string; out: string }[] {
  return [
    {
      cmd: "ps -e",
      out: loosened.pid
        ? "PID 1 is the host's systemd; every host process is listed"
        : "PID 1 is nginx; only its workers and ps itself",
    },
    {
      cmd: "ip -br addr",
      out: loosened.net
        ? "lo, eth0, wlan0, docker0, veth…   (host interfaces)"
        : "lo, eth0@if7   (one veth end)",
    },
    {
      cmd: "cat /sys/fs/cgroup/memory.max",
      out: loosened.nomem ? "max   (only host memory limits it)" : "268435456",
    },
    {
      cmd: "grep CapEff /proc/self/status",
      out: loosened.priv
        ? "000001ffffffffff   (all capabilities)"
        : "00000000a80425fb   (default set)",
    },
  ];
}
