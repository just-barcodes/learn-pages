import { IsolationDial } from "../components/IsolationDial";
import { Code, Ext, Simplified } from "../components/bits";
import type { Settings } from "../logic/isolation";

interface Props {
  dial: Settings;
  onDial: (dial: Settings) => void;
}

const NAMESPACES: [string, string, string][] = [
  ["mount", "the mount table: which file systems are mounted where", "new"],
  ["UTS", "hostname and domain name", "new"],
  ["IPC", "System V IPC objects and POSIX message queues", "new"],
  [
    "PID",
    "process IDs: numbering starts at 1, and only processes in the namespace are visible",
    "new",
  ],
  ["network", "interfaces, routes, firewall rules, ports", "new"],
  ["cgroup", "which part of the cgroup tree looks like the root", "new (cgroup v2)"],
  ["user", "user and group IDs, and the capabilities that go with them", "host's"],
  ["time", "the boot-time and monotonic clocks", "host's"],
];

export function Kernel({ dial, onDial }: Props) {
  return (
    <>
      <p>
        A container is these mechanisms applied together to one process tree. They are independent,
        so any one of them can be loosened alone. The dial at the end of this section shows what
        each stops.
      </p>

      <h3 id="kernel-namespaces">Namespaces: what the process can see</h3>
      <p>
        A namespace wraps one global resource so that the processes in it see their own instance (
        <Ext href="https://man7.org/linux/man-pages/man7/namespaces.7.html">namespaces(7)</Ext>). A
        process gets new ones from{" "}
        <Ext href="https://man7.org/linux/man-pages/man2/clone.2.html">clone(2)</Ext> or{" "}
        <Ext href="https://man7.org/linux/man-pages/man2/unshare.2.html">unshare(2)</Ext> with a{" "}
        <code>CLONE_NEW…</code> flag, and joins existing ones with{" "}
        <Ext href="https://man7.org/linux/man-pages/man2/setns.2.html">setns(2)</Ext>. There are
        eight kinds:
      </p>
      <table className="plain">
        <thead>
          <tr>
            <th scope="col">Namespace</th>
            <th scope="col">Isolates</th>
            <th scope="col">Docker default</th>
          </tr>
        </thead>
        <tbody>
          {NAMESPACES.map(([name, what, docker]) => (
            <tr key={name}>
              <td data-label="Namespace">{name}</td>
              <td data-label="Isolates">{what}</td>
              <td data-label="Docker default">{docker}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        A shared namespace undoes exactly that isolation and nothing else. With{" "}
        <code>--pid=host</code> the container sees every host process. With{" "}
        <code>--network=host</code> nginx binds port 80 on the host itself, and Docker ignores{" "}
        <code>-p</code>. Namespaces hide things; they do not limit how much a process uses, and they
        do not take away root's powers.
      </p>

      <h3 id="kernel-cgroups">cgroup v2: how much it can use</h3>
      <p>
        cgroup v2 is one tree mounted at <code>/sys/fs/cgroup</code>. Each directory is a group, its
        files are the controls, and every process belongs to exactly one group (
        <Ext href="https://docs.kernel.org/admin-guide/cgroup-v2.html">cgroup v2 docs</Ext>). The
        flags of <code>docker run</code> become values in those files (
        <Ext href="https://docs.docker.com/engine/containers/resource_constraints/">
          Docker resource constraints
        </Ext>
        ):
      </p>
      <Code>{`--memory 256m      →  memory.max  268435456
--cpus 1.5         →  cpu.max     150000 100000
--pids-limit 200   →  pids.max    200`}</Code>
      <p>
        When the group needs more memory than <code>memory.max</code> and the kernel cannot reclaim
        enough, the OOM killer kills a process in that group and counts it in{" "}
        <code>memory.events</code>. If the victim is the container's PID 1, the container exits with
        code 137: 128 plus signal 9, SIGKILL. If it is an nginx worker, the master starts a new one
        and the container keeps running. Without <code>--memory</code>, <code>memory.max</code> is{" "}
        <code>max</code>: only the host's memory limits the container, and when the host runs out,
        the kernel picks a victim among all its processes.
      </p>

      <h3 id="kernel-rootfs">overlayfs and pivot_root: what it sees as /</h3>
      <p>
        Image layers are stored unpacked, one directory per layer. overlayfs stacks them into one
        tree (<Ext href="https://docs.kernel.org/filesystems/overlayfs.html">overlayfs docs</Ext>
        ): read-only lower directories, one writable upper directory, and a work directory it needs
        internally. From the host, the container's mount looks like this:
      </p>
      <Code>{`$ sudo grep ' / ' /proc/4233/mountinfo
… / / rw,relatime - overlay overlay rw,lowerdir=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/7/fs:/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/6/fs:…:/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/1/fs,upperdir=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/8/fs,workdir=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/8/work`}</Code>
      <ul>
        <li>
          The leftmost <code>lowerdir</code> is the top layer. A read returns the file from the
          topmost directory that has it.
        </li>
        <li>
          Writing to a file from a lower layer first copies the whole file up into{" "}
          <code>upperdir</code>. A large file pays for this on its first write.
        </li>
        <li>
          Deleting a file from a lower layer writes a whiteout, a character device 0/0, into{" "}
          <code>upperdir</code>. The layer below still holds the bytes.
        </li>
        <li>
          <code>upperdir</code> is the container's writable layer. <code>docker rm</code> deletes
          it; the image layers stay.
        </li>
      </ul>
      <p>
        runc then calls{" "}
        <Ext href="https://man7.org/linux/man-pages/man2/pivot_root.2.html">pivot_root(2)</Ext>{" "}
        inside the new mount namespace: the overlay becomes <code>/</code> and the old root is
        unmounted. chroot only changes where path lookups start, and a root process can get out of
        it. After pivot_root the host's tree is not mounted in the container at all.
      </p>
      <Simplified>
        the paths are those of the containerd image store, the default for new installs of Docker
        Engine 29 (<Ext href="https://docs.docker.com/engine/storage/containerd/">Docker docs</Ext>
        ). Older installs use the overlay2 driver under <code>/var/lib/docker/overlay2</code>; the
        mount is the same kind.
      </Simplified>

      <h3 id="kernel-privilege">Capabilities, seccomp, AppArmor and SELinux: what it can do</h3>
      <p>
        nginx's master process is uid 0, and with no user namespace that is uid 0 on the host. What
        keeps it in check are filters that the kernel applies on every call, independently of each
        other:
      </p>
      <ul>
        <li>
          <strong>Capabilities</strong> split root's power into about 40 bits (
          <Ext href="https://man7.org/linux/man-pages/man7/capabilities.7.html">
            capabilities(7)
          </Ext>
          ). Docker keeps 14, such as <code>CAP_CHOWN</code>, <code>CAP_NET_BIND_SERVICE</code> and{" "}
          <code>CAP_KILL</code>. The dropped ones include <code>CAP_SYS_ADMIN</code> (mount, most
          namespace operations), <code>CAP_NET_ADMIN</code>, <code>CAP_SYS_PTRACE</code> and{" "}
          <code>CAP_SYS_MODULE</code>. Podman keeps 11: it also drops <code>CAP_NET_RAW</code>,{" "}
          <code>CAP_MKNOD</code> and <code>CAP_AUDIT_WRITE</code>.
        </li>
        <li>
          <strong>seccomp</strong> runs a BPF filter on every system call (
          <Ext href="https://man7.org/linux/man-pages/man2/seccomp.2.html">seccomp(2)</Ext>).
          Docker's default profile lists the calls it allows and refuses all others. It refuses
          about 44 of more than 300 (
          <Ext href="https://docs.docker.com/engine/security/seccomp/">Docker seccomp docs</Ext>,{" "}
          <Ext href="https://github.com/moby/profiles/blob/main/seccomp/default.json">
            default.json
          </Ext>
          ), such as <code>kexec_load</code> and <code>keyctl</code>, and <code>reboot</code> unless
          the process has <code>CAP_SYS_BOOT</code>. A refused call fails with EPERM. Some calls,
          such as <code>mount</code> and <code>unshare</code>, are allowed only if the process has{" "}
          <code>CAP_SYS_ADMIN</code> (
          <Ext href="https://docs.docker.com/engine/security/seccomp/">Docker seccomp docs</Ext>).
        </li>
        <li>
          <strong>AppArmor or SELinux</strong> adds rules: AppArmor by path, SELinux by label.
          Docker's <code>docker-default</code> AppArmor profile denies <code>mount</code>, writes to
          most of <code>/proc</code> and <code>/sys</code>, and signals to processes outside the
          profile (
          <Ext href="https://github.com/moby/profiles/blob/main/apparmor/template.go">
            docker-default template
          </Ext>
          ). On Fedora and RHEL, SELinux runs containers as type <code>container_t</code> with a
          per-container MCS label (Multi-Category Security categories that keep containers apart
          from each other).
        </li>
      </ul>
      <p>
        <code>--privileged</code> turns most of this off at once: all capabilities, no seccomp
        profile, no AppArmor profile or SELinux label, every host device, and <code>/sys</code> and
        the cgroup mounts writable (
        <Ext href="https://docs.docker.com/reference/cli/docker/container/run/#privileged">
          docker run reference
        </Ext>
        ). Namespaces and cgroups stay. With the host's disks in <code>/dev</code> and{" "}
        <code>CAP_SYS_ADMIN</code>, a process can mount the host's root file system. Treat a
        privileged container as root on the host.
      </p>
      <p>
        A user namespace fixes the root problem at its source. uid 0 inside maps to an unprivileged
        uid outside, and capabilities then count only for resources that the namespace owns (
        <Ext href="https://man7.org/linux/man-pages/man7/user_namespaces.7.html">
          user_namespaces(7)
        </Ext>
        ). Rootless Podman always uses one. Docker offers{" "}
        <Ext href="https://docs.docker.com/engine/security/rootless/">rootless mode</Ext> and{" "}
        <Ext href="https://docs.docker.com/engine/security/userns-remap/">userns-remap</Ext>, but
        uses neither by default.
      </p>

      <h3 id="kernel-dial">Loosen one thing at a time</h3>
      <p>
        Change the flags and read what commands inside the container now return. Changed outputs are
        highlighted, and so are the kernel mechanisms you loosened in the stack.
      </p>
      <IsolationDial settings={dial} onChange={onDial} />
      <Simplified>
        the outputs are from an example Ubuntu host with AppArmor, shortened. The nginx image has no{" "}
        <code>ps</code> or <code>ip</code>; imagine them installed. On an SELinux host the{" "}
        <code>kill</code> and <code>mount</code> results come from SELinux instead, and rootless
        Podman keeps its SELinux label <code>container_t</code>; only <code>--privileged</code>{" "}
        lifts it.
      </Simplified>
    </>
  );
}
