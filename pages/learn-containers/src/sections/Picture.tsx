import { Ext } from "../components/bits";

interface Hop {
  name: string;
  job: string;
  lives: string;
  /** The call to the next box down. */
  edge: string;
}

const DOCKER: Hop[] = [
  {
    name: "docker CLI",
    job: "Turns the command into HTTP requests.",
    lives: "one command",
    edge: "REST, /var/run/docker.sock",
  },
  {
    name: "dockerd",
    job: "Docker API, networks, volumes, builds with BuildKit. Writes the OCI runtime spec.",
    lives: "daemon",
    edge: "gRPC, /run/containerd/containerd.sock",
  },
  {
    name: "containerd",
    job: "Pulls and stores images, unpacks layers into snapshots, tracks containers and tasks.",
    lives: "daemon",
    edge: "starts the shim, then ttRPC",
  },
  {
    name: "containerd-shim-runc-v2",
    job: "Parent of the container process. Holds its stdio, reports its exit.",
    lives: "as long as the container",
    edge: "runc create, runc start, with config.json",
  },
  {
    name: "runc",
    job: "Creates the container from config.json, starts it, exits.",
    lives: "until the container is created or started",
    edge: "clone, mount, pivot_root, capset, seccomp, execve",
  },
];

const PODMAN: Hop[] = [
  {
    name: "podman",
    job: "CLI and engine in one: user namespace, image storage, config.json. Exits when done.",
    lives: "one command",
    edge: "fork/exec",
  },
  {
    name: "conmon",
    job: "Parent of the container process. Holds its stdio, writes its exit code.",
    lives: "as long as the container",
    edge: "crun create (podman runs crun start)",
  },
  {
    name: "crun",
    job: "Creates the container from config.json, starts it, exits.",
    lives: "until the container is created or started",
    edge: "the same system calls",
  },
];

function Column({ title, hops }: { title: string; hops: Hop[] }) {
  return (
    <section className="pic-col" aria-label={title}>
      <h3>{title}</h3>
      <ol>
        {hops.map((h) => (
          <li key={h.name}>
            <div className="pic-box">
              <strong>{h.name}</strong>
              <span>{h.job}</span>
              <span className="pic-lives">Lifetime: {h.lives}</span>
            </div>
            <p className="pic-edge">{h.edge}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Picture() {
  return (
    <>
      <p>
        Every box from the page, from the command you type to the kernel. The text between two boxes
        is how the upper one calls the lower one.
      </p>
      <figure className="pic">
        <div className="pic-cols">
          <Column title="Docker" hops={DOCKER} />
          <Column title="Podman, rootless" hops={PODMAN} />
        </div>
        <div className="pic-kernel">
          <strong>Linux kernel</strong>
          <span>
            namespaces (view) · cgroups (budget) · overlayfs and pivot_root (root file system) ·
            capabilities, seccomp, AppArmor or SELinux (powers) · user namespaces (rootless)
          </span>
        </div>
        <div className="pic-proc">
          <strong>nginx</strong>
          <span>
            an ordinary process: PID 4233 on the host with Docker, 5160 with rootless Podman, PID 1
            in its namespaces
          </span>
        </div>
        <figcaption>
          On a Kubernetes node, the kubelet replaces the top boxes. It calls containerd's CRI plugin
          or CRI-O over gRPC (
          <Ext href="https://kubernetes.io/docs/concepts/architecture/cri/">CRI</Ext>), and the rest
          of the chain is the same: a shim or conmon, then runc or crun, then the kernel. Docker
          Desktop puts the whole Docker column and the kernel inside a Linux VM.
        </figcaption>
      </figure>

      <h3>The short version</h3>
      <p>
        A container is a normal Linux process. The kernel gives it its own namespaces, a cgroup with
        limits, an overlay of image layers as its root, and fewer powers. runc, or crun, sets that
        up from a config.json and exits. A small monitor, the containerd shim or conmon, stays as
        the process's parent. Everything above that (dockerd, containerd, Podman, CRI-O) handles
        images, APIs and lifecycle. That is why a container keeps running while containerd restarts
        (or dockerd, with live-restore), why Podman needs no daemon, and why Kubernetes can swap
        Docker for containerd or CRI-O without changing your images.
      </p>
    </>
  );
}
