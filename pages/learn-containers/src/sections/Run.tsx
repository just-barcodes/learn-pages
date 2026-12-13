import { RunTrace } from "../components/RunTrace";
import { Code, Ext, Simplified } from "../components/bits";
import type { Tool } from "../logic/trace";

interface Props {
  tool: Tool;
  stepIndex: number;
  onTool: (tool: Tool) => void;
  onStepIndex: (stepIndex: number) => void;
}

export function Run({ tool, stepIndex, onTool, onStepIndex }: Props) {
  return (
    <>
      <p>
        <code>docker run</code> passes through five programs before nginx runs. Each owns one part
        of the job:
      </p>
      <table className="plain">
        <thead>
          <tr>
            <th scope="col">Program</th>
            <th scope="col">Owns</th>
            <th scope="col">Lifetime</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td data-label="Program">docker CLI</td>
            <td data-label="Owns">
              Nothing. It sends HTTP requests to the Engine API on <code>/var/run/docker.sock</code>
              .
            </td>
            <td data-label="Lifetime">One command</td>
          </tr>
          <tr>
            <td data-label="Program">dockerd</td>
            <td data-label="Owns">
              The Docker API, networks, volumes, builds (BuildKit runs inside it). It turns flags
              into an OCI runtime spec.
            </td>
            <td data-label="Lifetime">Daemon</td>
          </tr>
          <tr>
            <td data-label="Program">containerd</td>
            <td data-label="Owns">
              Images, snapshots of their layers, containers and tasks (running processes), behind a
              gRPC API. Docker's objects live in containerd's namespace <code>moby</code>, a
              grouping inside containerd, not a Linux namespace.
            </td>
            <td data-label="Lifetime">Daemon</td>
          </tr>
          <tr>
            <td data-label="Program">containerd-shim-runc-v2</td>
            <td data-label="Owns">
              One container: it starts runc, becomes the parent of the container's process, holds
              its stdin, stdout and stderr, and reports its exit to containerd.
            </td>
            <td data-label="Lifetime">As long as the container</td>
          </tr>
          <tr>
            <td data-label="Program">runc</td>
            <td data-label="Owns">
              Creating the container from <code>config.json</code>: namespaces, cgroup, mounts,
              capabilities, seccomp.
            </td>
            <td data-label="Lifetime">Until the container is created or started</td>
          </tr>
        </tbody>
      </table>

      <h3 id="run-trace">Step through it</h3>
      <p>
        The stack beside this text highlights the programs that act in each step. The kernel never
        acts on its own: runc calls into it. Switch to rootless Podman to see a chain without a
        daemon.
      </p>
      <RunTrace tool={tool} stepIndex={stepIndex} onTool={onTool} onStepIndex={onStepIndex} />
      <Simplified>
        the image is already pulled, and the network setup for <code>-p 8080:80</code> (a veth pair,
        NAT rules, docker-proxy) is left out. Some calls are folded into one step. The order follows{" "}
        <Ext href="https://github.com/opencontainers/runc/blob/v1.6.0/libcontainer/standard_init_linux.go">
          runc's init code
        </Ext>{" "}
        and the{" "}
        <Ext href="https://github.com/containerd/containerd/blob/v2.4.3/core/runtime/v2/README.md">
          containerd shim docs
        </Ext>
        .
      </Simplified>

      <h3 id="run-spec">The handoff to runc: config.json</h3>
      <p>
        The engines that manage containers and the OCI runtime that creates one meet at a single
        file. The{" "}
        <Ext href="https://github.com/opencontainers/runtime-spec/blob/v1.3.0/config.md">
          OCI runtime spec
        </Ext>{" "}
        defines it, together with the operations <code>create</code>, <code>start</code>,{" "}
        <code>kill</code> and <code>delete</code> (
        <Ext href="https://github.com/opencontainers/runtime-spec/blob/v1.3.0/runtime.md">
          runtime.md
        </Ext>
        ). This is the <code>config.json</code> in the bundle containerd wrote for <code>web</code>,
        shortened:
      </p>
      <Code label="config.json, shortened">{`$ sudo cat /run/containerd/io.containerd.runtime.v2.task/moby/3f9c…/config.json
{
  "ociVersion": "1.3.0",
  "process": {
    "args": ["/docker-entrypoint.sh", "nginx", "-g", "daemon off;"],
    "user": { "uid": 0, "gid": 0 },
    "capabilities": {
      "bounding": ["CAP_CHOWN", "CAP_DAC_OVERRIDE", "CAP_FSETID", "CAP_FOWNER",
                   "CAP_MKNOD", "CAP_NET_RAW", "CAP_SETGID", "CAP_SETUID",
                   "CAP_SETFCAP", "CAP_SETPCAP", "CAP_NET_BIND_SERVICE",
                   "CAP_SYS_CHROOT", "CAP_KILL", "CAP_AUDIT_WRITE"],
      "effective": ["…the same 14…"]
    },
    "apparmorProfile": "docker-default"
  },
  "root": { "path": "/run/containerd/io.containerd.runtime.v2.task/moby/3f9c…/rootfs" },
  "hostname": "3f9c4d2a17b8",
  "linux": {
    "namespaces": [
      { "type": "mount" }, { "type": "network" }, { "type": "uts" },
      { "type": "pid" }, { "type": "ipc" }, { "type": "cgroup" }
    ],
    "cgroupsPath": "system.slice:docker:3f9c…",
    "resources": { "memory": { "limit": 268435456 } },
    "seccomp": { "defaultAction": "SCMP_ACT_ERRNO", "defaultErrnoRet": 1, "syscalls": ["…"] },
    "maskedPaths": ["/proc/kcore", "/proc/keys", "…"],
    "readonlyPaths": ["/proc/bus", "/proc/sys", "…"]
  }
}`}</Code>
      <p>
        Every flag of <code>docker run</code> that affects isolation ends up here.{" "}
        <code>--memory 256m</code> is the memory limit, the image's <code>ENTRYPOINT</code> and{" "}
        <code>CMD</code> are <code>process.args</code>, and the capability list is Docker's default
        set (
        <Ext href="https://github.com/moby/moby/blob/docker-v29.10.2/daemon/pkg/oci/caps/defaults.go">
          moby source
        </Ext>
        ). Any runtime that implements the spec can sit at the bottom: runc, crun, or a VM-based
        one. That is why Podman and CRI-O can use crun, and why containerd can use either.
      </p>

      <h3>What stays running</h3>
      <p>
        Once nginx runs, runc is gone. The shim is nginx's parent. containerd talks to the shim, and
        dockerd talks only to containerd. Restart containerd, and the shim and nginx keep running;
        containerd finds them again through the shim's socket. dockerd is the same, if{" "}
        <Ext href="https://docs.docker.com/engine/daemon/live-restore/">live-restore</Ext> is on. By
        default, dockerd stops its containers when it shuts down. Try both with the restart button
        at the end of the trace.
      </p>
    </>
  );
}
