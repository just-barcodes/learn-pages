import type { StackBoxId } from "./sections";
import type { ProcNode } from "./tree";

export type Tool = "docker" | "podman";

export interface TraceStep {
  /** The program that acts in this step. */
  actor: string;
  /** The stack boxes to light: the actor and, for a call, the box it calls. */
  boxes: StackBoxId[];
  /** The API call, command or system call the actor makes. */
  call: string;
  /** What happens and why, in one or two sentences. */
  text: string;
  /** The host's process tree after the step. */
  tree: ProcNode;
}

// PIDs match the examples elsewhere on the page. runc init keeps its PID when it execs,
// which is why nginx has the PID runc init had.
const nginx = (pid: number, workers: [number, number]): ProcNode => ({
  label: `nginx: master process (${pid})`,
  children: [
    { label: `nginx: worker process (${workers[0]})` },
    { label: `nginx: worker process (${workers[1]})` },
  ],
});

/** The host's process tree with Docker: dockerd may be gone, the CLI may still be running. */
const dockerHost = (
  shimNode: ProcNode | null,
  { cliRunning, dockerdPid = 930 }: { cliRunning: boolean; dockerdPid?: number },
): ProcNode => ({
  label: "systemd (1)",
  children: [
    { label: "containerd (812)" },
    { label: `dockerd (${dockerdPid})` },
    ...(shimNode ? [shimNode] : []),
    { label: "bash (2100)", children: cliRunning ? [{ label: "docker run … (4180)" }] : [] },
  ],
});

const shim = (...children: ProcNode[]): ProcNode => ({
  label: "containerd-shim-runc-v2 (4211)",
  children,
});

/** docker run -d --name web --memory 256m -p 8080:80 nginx:1.27, rootful, image already pulled. */
export const DOCKER_TRACE: TraceStep[] = [
  {
    actor: "docker CLI",
    boxes: ["docker-cli", "dockerd"],
    call: "POST /containers/create?name=web",
    text: "The CLI is an HTTP client. It sends the request to dockerd over /var/run/docker.sock. dockerd stores the container's configuration and prepares its empty writable layer. No process exists yet.",
    tree: dockerHost(null, { cliRunning: true }),
  },
  {
    actor: "docker CLI",
    boxes: ["docker-cli", "dockerd"],
    call: "POST /containers/3f9c…/start",
    text: "The second request starts the container by the ID that create returned. The next steps happen inside this call.",
    tree: dockerHost(null, { cliRunning: true }),
  },
  {
    actor: "dockerd",
    boxes: ["dockerd", "containerd"],
    call: "containerd gRPC: Containers.Create, Tasks.Create",
    text: "dockerd turns the image config and the flags into an OCI runtime spec: --memory 256m becomes a memory limit of 268435456 bytes. It hands the spec to containerd, in containerd's namespace moby (a grouping inside containerd, not a Linux namespace).",
    tree: dockerHost(null, { cliRunning: true }),
  },
  {
    actor: "containerd",
    boxes: ["containerd", "shim"],
    call: "containerd-shim-runc-v2 start",
    text: "containerd writes the bundle, a directory with config.json, and starts a shim for this container. The shim starts a copy of itself in the background and the first copy exits, so the shim's parent is PID 1, not containerd.",
    tree: dockerHost(shim(), { cliRunning: true }),
  },
  {
    actor: "shim",
    boxes: ["shim", "runc"],
    call: "runc create --bundle /run/containerd/io.containerd.runtime.v2.task/moby/3f9c… 3f9c…",
    text: "containerd's snapshotter has prepared an overlay mount: the image layers below, an empty writable layer on top. The shim mounts it at rootfs/ inside the bundle, then runs runc.",
    tree: dockerHost(shim({ label: "runc create (4220)" }), { cliRunning: true }),
  },
  {
    actor: "runc",
    boxes: ["runc", "kernel"],
    call: "clone(CLONE_NEWNS | CLONE_NEWUTS | CLONE_NEWIPC | CLONE_NEWPID | CLONE_NEWNET | CLONE_NEWCGROUP)",
    text: "runc reads config.json, has systemd create the cgroup docker-3f9c….scope with memory.max = 268435456, and starts its child runc init inside new namespaces and that cgroup.",
    tree: dockerHost(
      shim({ label: "runc create (4220)", children: [{ label: "runc init (4233)" }] }),
      { cliRunning: true },
    ),
  },
  {
    actor: "runc init",
    boxes: ["runc", "kernel"],
    call: 'mount(…), pivot_root(".", "."), sethostname, capset, seccomp(…)',
    text: "Inside the new namespaces, runc init mounts /proc, /dev and /sys, makes the overlay its root with pivot_root, sets the hostname, drops to the 14 default capabilities and installs the seccomp filter. Then it blocks on a FIFO, exec.fifo. The process exists, but nginx has not started.",
    tree: dockerHost(
      shim({ label: "runc create (4220)", children: [{ label: "runc init (4233)" }] }),
      { cliRunning: true },
    ),
  },
  {
    actor: "runc",
    boxes: ["runc", "shim"],
    call: "exit(0)",
    text: "runc create exits. Its child runc init is orphaned and adopted by the shim, which marked itself a child subreaper (PR_SET_CHILD_SUBREAPER). The container is now in the created state.",
    tree: dockerHost(shim({ label: "runc init (4233)" }), { cliRunning: true }),
  },
  {
    actor: "dockerd",
    boxes: ["dockerd", "containerd", "shim"],
    call: "containerd gRPC: Tasks.Start → shim (ttRPC): Start",
    text: "dockerd asks containerd to start the task, and containerd passes this on to the shim.",
    tree: dockerHost(shim({ label: "runc init (4233)" }), { cliRunning: true }),
  },
  {
    actor: "shim",
    boxes: ["shim", "runc"],
    call: "runc start 3f9c…",
    text: "runc start opens exec.fifo. That unblocks runc init.",
    tree: dockerHost(shim({ label: "runc init (4233)" }, { label: "runc start (4240)" }), {
      cliRunning: true,
    }),
  },
  {
    actor: "runc init",
    boxes: ["runc", "kernel"],
    call: 'execve("/docker-entrypoint.sh", ["/docker-entrypoint.sh", "nginx", "-g", "daemon off;"], …)',
    text: "runc init replaces itself with the image's entrypoint. The PID stays 4233; inside the container it is PID 1. The script ends with exec nginx. runc start exits, and docker run prints the container ID and exits.",
    tree: dockerHost(shim(nginx(4233, [4290, 4291])), { cliRunning: false }),
  },
];

/** The host's process tree with rootless Podman: the given processes run under systemd --user. */
const podmanHost = (
  userProcesses: ProcNode[],
  { cliRunning }: { cliRunning: boolean },
): ProcNode => ({
  label: "systemd (1)",
  children: [
    { label: "systemd --user (1500)", children: userProcesses },
    { label: "bash (2100)", children: cliRunning ? [{ label: "podman run … (5100)" }] : [] },
  ],
});

const pause = { label: "catatonit -P (5110)" };
const pasta = { label: "pasta (5130)" };
const conmon = (...children: ProcNode[]): ProcNode => ({ label: "conmon (5140)", children });

/** podman run -d --name web --memory 256m -p 8080:80 nginx:1.27, rootless as uid 1000. */
export const PODMAN_TRACE: TraceStep[] = [
  {
    actor: "podman",
    boxes: ["podman", "kernel"],
    call: "unshare(CLONE_NEWUSER), newuidmap",
    text: "Rootless Podman first enters a user namespace in which your uid 1000 is uid 0. The rest of the mapping comes from your range in /etc/subuid. A pause process holds the namespace so the next podman command joins the same one.",
    tree: podmanHost([pause], { cliRunning: true }),
  },
  {
    actor: "podman",
    boxes: ["podman", "kernel"],
    call: "mount -t overlay …, write config.json",
    text: "podman records the container in its SQLite database, mounts the image layers as an overlay and writes the OCI runtime spec to ~/.local/share/containers/storage/overlay-containers/<id>/userdata/config.json.",
    tree: podmanHost([pause], { cliRunning: true }),
  },
  {
    actor: "podman",
    boxes: ["podman", "conmon"],
    call: "fork/exec conmon",
    text: "podman starts pasta, a user-mode network helper that connects the container's network namespace to the host without root, and conmon, one per container. conmon detaches, so its parent is not podman.",
    tree: podmanHost([pause, pasta, conmon()], { cliRunning: true }),
  },
  {
    actor: "conmon",
    boxes: ["conmon", "crun"],
    call: "crun create --bundle … <id>",
    text: "conmon runs the OCI runtime. Podman uses crun where it is installed, runc otherwise.",
    tree: podmanHost([pause, pasta, conmon({ label: "crun create (5150)" })], { cliRunning: true }),
  },
  {
    actor: "crun",
    boxes: ["crun", "kernel"],
    call: "clone(CLONE_NEWNS | CLONE_NEWUTS | CLONE_NEWIPC | CLONE_NEWPID | CLONE_NEWNET | CLONE_NEWCGROUP), pivot_root, seccomp(…)",
    text: "crun does the same work as runc and runc init: namespaces, cgroup (through systemd --user), mounts, pivot_root, capabilities, seccomp. The container process then waits to be started.",
    tree: podmanHost(
      [
        pause,
        pasta,
        conmon({ label: "crun create (5150)", children: [{ label: "crun: container (5160)" }] }),
      ],
      { cliRunning: true },
    ),
  },
  {
    actor: "crun",
    boxes: ["crun", "conmon"],
    call: "exit(0)",
    text: "crun create exits and conmon, a subreaper like containerd's shim, adopts the container process.",
    tree: podmanHost([pause, pasta, conmon({ label: "crun: container (5160)" })], {
      cliRunning: true,
    }),
  },
  {
    actor: "podman",
    boxes: ["podman", "crun"],
    call: "crun start <id>",
    text: "podman itself runs crun start. The container process execs /docker-entrypoint.sh, which execs nginx.",
    tree: podmanHost([pause, pasta, conmon(nginx(5160, [5190, 5191]))], { cliRunning: true }),
  },
  {
    actor: "podman",
    boxes: ["podman"],
    call: "exit(0)",
    text: "podman exits. No daemon is left: conmon holds the container's stdio, waits for it to exit and writes the exit code to a file that the next podman command reads.",
    tree: podmanHost([pause, pasta, conmon(nginx(5160, [5190, 5191]))], { cliRunning: false }),
  },
];

export function traceFor(tool: Tool): TraceStep[] {
  return tool === "docker" ? DOCKER_TRACE : PODMAN_TRACE;
}

export interface RestartOutcome {
  survives: boolean;
  text: string;
  tree: ProcNode;
}

/** systemd starts a new dockerd on restart, so it gets a new PID. */
const RESTARTED_DOCKERD_PID = 5310;

/** What `systemctl restart docker` does to the running container. */
export function restartOutcome(liveRestore: boolean): RestartOutcome {
  if (liveRestore) {
    return {
      survives: true,
      text: "dockerd exits and starts again. containerd, the shim and nginx keep running: nginx's parent is the shim, and nothing in the container waits on dockerd. The new dockerd (a new PID) reconnects to containerd and finds the container. dockerd normally reads the container's output from a pipe; if it stays down for long, a full pipe blocks the container's logging.",
      tree: dockerHost(shim(nginx(4233, [4290, 4291])), {
        cliRunning: false,
        dockerdPid: RESTARTED_DOCKERD_PID,
      }),
    };
  }
  return {
    survives: false,
    text: "Without live-restore, dockerd stops its containers when it shuts down. nginx gets its stop signal (SIGQUIT, from the image's STOPSIGNAL), the shim reports the exit to containerd and exits too. After the restart the container is stopped, unless a restart policy starts it again.",
    tree: dockerHost(null, { cliRunning: false, dockerdPid: RESTARTED_DOCKERD_PID }),
  };
}
