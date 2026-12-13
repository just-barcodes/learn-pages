import type { ReactNode } from "react";
import { titleOf, type SectionId } from "../logic/sections";

const MISTAKES: { claim: ReactNode; answer: ReactNode; see: SectionId }[] = [
  {
    claim: "A container is a lightweight VM with its own kernel.",
    answer: (
      <>
        It is a process on the host's kernel. <code>uname -r</code> prints the host's version, and a
        kernel bug reachable from inside affects the whole host. Only VM-based runtimes and Docker
        Desktop's VM add a second kernel.
      </>
    ),
    see: "process",
  },
  {
    claim: "Docker is one program, and Podman is a clone of it.",
    answer: (
      <>
        Docker is a chain of five programs with two daemons. Podman shares the CLI syntax, the image
        format and the runtime spec, but has no daemon and runs rootless when a normal user starts
        it.
      </>
    ),
    see: "run",
  },
  {
    claim: "An image is one file system snapshot.",
    answer: (
      <>
        It is an index, a manifest per platform, a config and a list of layer tarballs, all
        addressed by digest. The container's file system is assembled from the layers by overlayfs
        at start.
      </>
    ),
    see: "images",
  },
  {
    claim: "Every Dockerfile line is a layer, and the cache is keyed on the line's text.",
    answer: (
      <>
        Only <code>RUN</code>, <code>COPY</code> and <code>ADD</code> make layers. A{" "}
        <code>COPY</code> step's key includes the files' contents, and every key includes the key of
        the step before it.
      </>
    ),
    see: "images",
  },
  {
    claim: (
      <>
        A tag such as <code>:1.4</code> always names the same image.
      </>
    ),
    answer: <>A tag is a movable pointer. Only a digest names fixed content.</>,
    see: "images",
  },
  {
    claim: (
      <>
        <code>docker push</code> uploads the whole image.
      </>
    ),
    answer: (
      <>
        It uploads only blobs the registry lacks; base layers are usually mounted or already there.
        A one-line change near the end of a Dockerfile uploads one small layer, a new config and a
        manifest.
      </>
    ),
    see: "images",
  },
  {
    claim: "Isolation is all or nothing.",
    answer: (
      <>
        It is namespaces, cgroups, capabilities, seccomp and AppArmor or SELinux, each switched
        separately. <code>--pid=host</code> removes one namespace and nothing else.
      </>
    ),
    see: "kernel",
  },
  {
    claim: (
      <>
        <code>--privileged</code> only adds a few capabilities.
      </>
    ),
    answer: (
      <>
        It adds all capabilities and removes seccomp, the AppArmor or SELinux confinement and the
        device restrictions. It keeps namespaces and cgroups, but with the host's disks visible the
        container can mount them.
      </>
    ),
    see: "kernel",
  },
  {
    claim: "Root in a container is not root on the host.",
    answer: (
      <>
        Without a user namespace it is uid 0 on the host, held back only by capabilities, seccomp
        and AppArmor or SELinux. Rootless Podman or Docker's user namespace options change that.
      </>
    ),
    see: "kernel",
  },
  {
    claim: "Exit code 137 means the container ran out of memory.",
    answer: (
      <>
        137 means SIGKILL. Check <code>OOMKilled</code> in docker inspect or the kernel log before
        raising the limit.
      </>
    ),
    see: "debug",
  },
  {
    claim: "Docker Desktop runs containers natively on macOS and Windows.",
    answer: (
      <>
        It runs Docker Engine in a Linux VM. Containers are Linux processes in that VM, and file
        sharing with the host crosses the VM boundary.
      </>
    ),
    see: "process",
  },
];

export function Pitfalls() {
  return (
    <dl className="mistakes">
      {MISTAKES.map((m, i) => (
        <div key={i}>
          <dt>{m.claim}</dt>
          <dd>
            {m.answer} See <a href={`#${m.see}`}>{titleOf(m.see)}</a>.
          </dd>
        </div>
      ))}
    </dl>
  );
}
