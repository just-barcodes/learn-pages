import { Ext } from "../components/bits";

const ROWS: { tool: string; cells: string[] }[] = [
  {
    tool: "Docker Engine",
    cells: [
      "dockerd and containerd, as root",
      "Optional rootless mode",
      "Yes, BuildKit in dockerd",
      "No; Kubernetes dropped it in 1.24",
      "runc",
      "Developer machines, CI, single servers",
    ],
  },
  {
    tool: "Docker Desktop",
    cells: [
      "Docker Engine inside a Linux VM",
      "The VM separates it from the host",
      "Yes",
      "No",
      "runc, in the VM",
      "macOS, Windows and Linux desktops",
    ],
  },
  {
    tool: "Podman",
    cells: [
      "None; conmon per container, optional API socket",
      "Yes, the default for non-root users",
      "Yes, with Buildah's library",
      "No",
      "crun where installed, else runc",
      "Servers run by systemd (Quadlet), RHEL and Fedora, desktops",
    ],
  },
  {
    tool: "containerd + nerdctl",
    cells: [
      "containerd",
      "Yes, with RootlessKit",
      "With a separate buildkitd",
      "Yes, built-in CRI plugin",
      "runc",
      "Kubernetes nodes; nerdctl gives it a Docker-like CLI",
    ],
  },
  {
    tool: "CRI-O",
    cells: [
      "crio, with conmon per container",
      "Not its use case",
      "No",
      "Yes, it implements only CRI",
      "crun by default",
      "Kubernetes nodes, OpenShift",
    ],
  },
];

const HEADERS = [
  "Daemon",
  "Rootless",
  "Builds images",
  "Kubernetes CRI",
  "Runtime",
  "Typical home",
];

export function Tools() {
  return (
    <>
      <p>
        All of these tools end in the same place: an OCI runtime that calls the same kernel with a
        config.json. They differ in what sits above the runtime, and that decides where each one
        fits.
      </p>
      <table className="plain tools">
        <thead>
          <tr>
            <th scope="col">Tool</th>
            {HEADERS.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.tool}>
              <th scope="row" data-label="Tool">
                {r.tool}
              </th>
              {r.cells.map((c, i) => (
                <td key={HEADERS[i]} data-label={HEADERS[i]}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Daemon or no daemon</h3>
      <p>
        Docker puts a long-lived root daemon between you and the containers. Anyone who can write to{" "}
        <code>/var/run/docker.sock</code> can start a privileged container, so access to the socket
        is root on the host. In exchange there is one API that tools like Compose and IDEs use.
      </p>
      <p>
        Podman has no daemon. Each <code>podman</code> command reads the state from disk, does its
        work and exits; the shim role goes to conmon, one per container. That fits systemd: with{" "}
        <Ext href="https://docs.podman.io/en/latest/markdown/podman-systemd.unit.5.html">
          Quadlet
        </Ext>
        , a <code>.container</code> file becomes a systemd service, and systemd starts, restarts and
        logs the container like any other unit. Podman can also serve a Docker-compatible API on a
        socket, started on demand.
      </p>

      <h3>Rootless</h3>
      <p>
        Rootless means that the whole stack, not only the container, runs as your user, inside a
        user namespace. Root in the container is your uid on the host. It is Podman's default for
        normal users (
        <Ext href="https://github.com/containers/podman/blob/main/docs/tutorials/rootless_tutorial.md">
          rootless tutorial
        </Ext>
        ). Docker and containerd can run rootless too, but as a separate setup (
        <Ext href="https://docs.docker.com/engine/security/rootless/">Docker rootless mode</Ext>
        ). The cost is the same everywhere: no ports below 1024 by default, and user-mode
        networking, which adds overhead compared with a veth pair.
      </p>

      <h3>Kubernetes and CRI</h3>
      <p>
        The kubelet does not run containers itself. It calls a CRI runtime over the Container
        Runtime Interface, a gRPC API for pods, containers and images (
        <Ext href="https://kubernetes.io/docs/concepts/architecture/cri/">Kubernetes CRI</Ext>).
        containerd implements CRI with a built-in plugin, so most nodes run containerd with runc.{" "}
        <Ext href="https://cri-o.io/">CRI-O</Ext> implements only CRI: the kubelet asks for a pod,
        and CRI-O pulls the images and runs each container with conmon and crun, its default OCI
        runtime (
        <Ext href="https://github.com/cri-o/cri-o/blob/v1.37.5/docs/crio.conf.5.md">crio.conf</Ext>
        ). It does not build images and has no Compose and no user-facing CLI; <code>
          crictl
        </code>{" "}
        is a debugging client for any CRI runtime. Docker Engine does not implement CRI, which is
        why Kubernetes removed its Docker support in 1.24. Images built with Docker run unchanged on
        containerd and CRI-O, because they are OCI images.
      </p>

      <h3>runc or crun</h3>
      <p>
        <Ext href="https://github.com/opencontainers/runc">runc</Ext> is written in Go and is the
        reference implementation of the runtime spec.{" "}
        <Ext href="https://github.com/containers/crun">crun</Ext> is written in C, starts containers
        faster and with less memory, and is the default of Podman and CRI-O where it is installed.
        Both read the same config.json, so the choice is rarely visible to you.
      </p>

      <h3>Choosing</h3>
      <ul>
        <li>
          Containers started by systemd on a server, rootless, with no daemon: Podman with Quadlet.
        </li>
        <li>
          A Kubernetes node: containerd, or CRI-O if you run OpenShift or prefer a CRI-only daemon.
        </li>
        <li>
          A developer machine or CI with Compose and the Docker API: Docker Engine, or Docker
          Desktop on macOS and Windows. Podman covers much of this too, with its Docker-compatible
          API.
        </li>
        <li>containerd without Docker, with a familiar CLI: nerdctl.</li>
      </ul>
    </>
  );
}
