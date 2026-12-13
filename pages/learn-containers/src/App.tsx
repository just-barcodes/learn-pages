import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { StackNav } from "./components/StackNav";
import { Ext } from "./components/bits";
import { DEFAULT_SETTINGS, changedMechanisms, type Settings } from "./logic/isolation";
import {
  SECTIONS,
  SECTION_BOXES,
  neighbours,
  resolveHash,
  titleOf,
  type StackBoxId,
  type SectionId,
} from "./logic/sections";
import { traceFor, type Tool } from "./logic/trace";
import { Debug } from "./sections/Debug";
import { Images } from "./sections/Images";
import { Kernel } from "./sections/Kernel";
import { Picture } from "./sections/Picture";
import { Pitfalls } from "./sections/Pitfalls";
import { Process } from "./sections/Process";
import { Run } from "./sections/Run";
import { Tools } from "./sections/Tools";
import { useTheme } from "./useTheme";

const GOALS: { section: SectionId; text: ReactNode }[] = [
  {
    section: "run",
    text: (
      <>
        Trace <code>docker run</code> (and <code>podman run</code>) from the CLI through dockerd,
        containerd, the shim and runc down to the system calls that create the process, and say
        which component owns each step.
      </>
    ),
  },
  {
    section: "kernel",
    text: (
      <>
        Explain each kernel mechanism a container is made of (namespaces, cgroup v2, overlayfs,
        capabilities, seccomp, AppArmor/SELinux, pivot_root) and predict what breaks when one is
        missing or loosened, e.g. <code>--privileged</code>, <code>--pid=host</code>, a missing
        memory limit.
      </>
    ),
  },
  {
    section: "images",
    text: (
      <>
        Explain what <code>docker build</code>, <code>push</code> and <code>pull</code> do: how
        BuildKit runs each step in a container and snapshots it into a layer, what the cache key is,
        what an OCI image holds (index, manifest, config, layers, digests), what push and pull
        transfer, and how overlayfs stacks the layers when the container starts.
      </>
    ),
  },
  {
    section: "tools",
    text: (
      <>
        Choose between Docker, Podman, containerd (with nerdctl) and CRI-O for a given setup, based
        on architecture differences: daemon vs daemonless, rootless, systemd integration, CRI.
      </>
    ),
  },
  {
    section: "debug",
    text: (
      <>
        Debug a container from the host: find its process, enter its namespaces with nsenter, read
        its cgroup limits and OOM kills, inspect its overlay mounts and the OCI runtime spec.
      </>
    ),
  },
  {
    section: "picture",
    text: <>Explain the stack to a colleague with one diagram from CLI to kernel.</>,
  },
];

const NO_CHANGED_MECHANISMS = new Set<never>();

/** The section and anchor from the URL hash, and whether to scroll to them. */
function useHashRoute() {
  // The first load scrolls only if the URL has a hash; every hash change scrolls.
  const [route, setRoute] = useState(() => ({
    ...resolveHash(location.hash),
    shouldScroll: location.hash !== "",
  }));
  useEffect(() => {
    const onHash = () => setRoute({ ...resolveHash(location.hash), shouldScroll: true });
    // A link to the hash already in the URL fires no hashchange; scroll and focus anyway.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href^='#']") : null;
      if (link && link.getAttribute("href") === location.hash) onHash();
    };
    addEventListener("hashchange", onHash);
    addEventListener("click", onClick);
    return () => {
      removeEventListener("hashchange", onHash);
      removeEventListener("click", onClick);
    };
  }, []);
  return route;
}

/**
 * Brings the start of a newly opened section into view without jumping when it is already
 * there: a reader who picks a tab or a stack box in view stays where they are. Otherwise the
 * tabs go to the top, or the heading itself when tabs, stack and heading do not fit together.
 */
function showSectionStart(heading: HTMLElement) {
  const h = heading.getBoundingClientRect();
  if (h.top >= 0 && h.bottom <= innerHeight) return;
  const sections = document.getElementById("sections");
  const fitsBelowTabs = sections && h.bottom - sections.getBoundingClientRect().top <= innerHeight;
  (fitsBelowTabs ? sections : heading).scrollIntoView();
}

export function App() {
  const { theme, toggle } = useTheme();
  const route = useHashRoute();
  const section = route.section;

  const [tool, setTool] = useState<Tool>("docker");
  const [stepIndex, setStepIndex] = useState(0);
  const [dial, setDial] = useState<Settings>(DEFAULT_SETTINGS);
  const steps = traceFor(tool);

  // After a hash change, show the target: an anchor inside the section, or the section's heading.
  useLayoutEffect(() => {
    if (!route.shouldScroll) return;
    const heading = document.getElementById("panel-h");
    const target = route.anchor ? document.getElementById(route.anchor) : heading;
    if (route.anchor) target?.scrollIntoView();
    else if (heading) showSectionStart(heading);
    // Move focus with the view, so keyboard users continue from the new section or anchor.
    if (target && target.tabIndex < 0) target.setAttribute("tabindex", "-1");
    target?.focus({ preventScroll: true });
  }, [route]);

  const litBoxes: StackBoxId[] =
    section === "run" ? steps[stepIndex].boxes : SECTION_BOXES[section];
  const { prev, next } = neighbours(section);

  return (
    <div className="page">
      <header className="head">
        <button type="button" className="theme" onClick={toggle}>
          {theme === "dark" ? "Light theme" : "Dark theme"}
        </button>
        <h1>How containers run</h1>
        <p className="lede">
          A container is an ordinary Linux process. The kernel gives it its own view of the system
          with namespaces, a resource budget with cgroups, a root file system stacked from image
          layers with overlayfs and pivot_root, and fewer privileges with capabilities, seccomp and
          AppArmor or SELinux. runc sets this up from a JSON spec and exits. The programs above it
          manage images, lifecycle and APIs: containerd and its shim, dockerd, Podman, CRI-O and
          BuildKit. An image is a set of layer tarballs plus two JSON documents, a manifest that
          lists them and a config, each named by the SHA-256 digest of its bytes.
        </p>
        <dl className="facts">
          <dt>For</dt>
          <dd>
            Developers who use Docker, Podman or Kubernetes and want to know what happens below the
            CLI. The page explains what the commands do, not how to use them.
          </dd>
          <dt>Covers</dt>
          <dd>
            Linux containers with Docker Engine (and how Docker Desktop's VM fits in), Podman
            including rootless, containerd and its shim, runc and crun, CRI-O and where the
            Kubernetes CRI sits, the OCI runtime and image specs, the kernel mechanisms, and image
            builds as far as they explain images.
          </dd>
          <dt>Leaves out</dt>
          <dd>
            Kubernetes scheduling and orchestration (
            <Ext href="https://kubernetes.io/docs/concepts/">Kubernetes concepts</Ext>), Windows
            containers (
            <Ext href="https://learn.microsoft.com/en-us/virtualization/windowscontainers/">
              Microsoft docs
            </Ext>
            ), VM-based and sandboxed runtimes such as{" "}
            <Ext href="https://katacontainers.io/">Kata Containers</Ext>,{" "}
            <Ext href="https://gvisor.dev/">gVisor</Ext> and{" "}
            <Ext href="https://firecracker-microvm.github.io/">Firecracker</Ext>, networking beyond
            the network namespace and a veth pair (<Ext href="https://www.cni.dev/">CNI</Ext>), and
            registries beyond push and pull (
            <Ext href="https://github.com/opencontainers/distribution-spec/blob/main/spec.md">
              OCI distribution spec
            </Ext>
            ).
          </dd>
          <dt>Versions</dt>
          <dd>
            Docker Engine 29.10, Podman 6.2, containerd 2.4, runc 1.6, crun 1.31, CRI-O 1.37,
            BuildKit 0.35, OCI runtime spec 1.3.0, OCI image spec 1.1.1, Linux with cgroup v2.
          </dd>
        </dl>
        <h2 className="goals-h">After this page you can</h2>
        <ol className="goals">
          {GOALS.map((g) => (
            <li key={g.section}>
              {g.text} <a href={`#${g.section}`}>{titleOf(g.section)}</a>
            </li>
          ))}
        </ol>
      </header>

      <div className="body" id="sections">
        <nav className="tabs" aria-label="Sections">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} aria-current={s.id === section ? "page" : undefined}>
              {s.title}
            </a>
          ))}
        </nav>
        <StackNav
          litBoxes={litBoxes}
          mode={section === "run" ? "trace" : "section"}
          changedMechanisms={section === "kernel" ? changedMechanisms(dial) : NO_CHANGED_MECHANISMS}
        />
        <main className="panel">
          <h2 id="panel-h" tabIndex={-1}>
            {titleOf(section)}
          </h2>
          {section === "process" && <Process />}
          {section === "run" && (
            <Run
              tool={tool}
              stepIndex={stepIndex}
              onTool={(t) => {
                setTool(t);
                setStepIndex(0);
              }}
              onStepIndex={setStepIndex}
            />
          )}
          {section === "kernel" && <Kernel dial={dial} onDial={setDial} />}
          {section === "images" && <Images />}
          {section === "tools" && <Tools />}
          {section === "debug" && <Debug />}
          {section === "pitfalls" && <Pitfalls />}
          {section === "picture" && <Picture />}
          <nav className="prevnext" aria-label="Previous and next section">
            {prev && (
              <a href={`#${prev}`} rel="prev">
                Previous: {titleOf(prev)}
              </a>
            )}
            {next && (
              <a href={`#${next}`} rel="next">
                Next: {titleOf(next)}
              </a>
            )}
          </nav>
        </main>
      </div>

      <footer className="foot">
        <h2>Sources</h2>
        <ul>
          <li>
            <Ext href="https://github.com/opencontainers/runtime-spec/tree/v1.3.0">
              OCI runtime spec 1.3.0
            </Ext>{" "}
            and{" "}
            <Ext href="https://github.com/opencontainers/image-spec/tree/v1.1.1">
              OCI image spec 1.1.1
            </Ext>
          </li>
          <li>
            <Ext href="https://github.com/opencontainers/runc">runc</Ext>,{" "}
            <Ext href="https://github.com/containers/crun">crun</Ext>,{" "}
            <Ext href="https://containerd.io/docs/">containerd</Ext>,{" "}
            <Ext href="https://github.com/moby/buildkit">BuildKit</Ext>
          </li>
          <li>
            <Ext href="https://docs.docker.com/engine/">Docker Engine docs</Ext>,{" "}
            <Ext href="https://docs.podman.io/">Podman docs</Ext>,{" "}
            <Ext href="https://cri-o.io/">CRI-O</Ext>,{" "}
            <Ext href="https://kubernetes.io/docs/concepts/architecture/cri/">Kubernetes CRI</Ext>
          </li>
          <li>
            Linux man pages:{" "}
            <Ext href="https://man7.org/linux/man-pages/man7/namespaces.7.html">namespaces(7)</Ext>,{" "}
            <Ext href="https://man7.org/linux/man-pages/man7/cgroups.7.html">cgroups(7)</Ext>,{" "}
            <Ext href="https://man7.org/linux/man-pages/man7/user_namespaces.7.html">
              user_namespaces(7)
            </Ext>
            ,{" "}
            <Ext href="https://man7.org/linux/man-pages/man7/capabilities.7.html">
              capabilities(7)
            </Ext>
            , <Ext href="https://man7.org/linux/man-pages/man2/seccomp.2.html">seccomp(2)</Ext>,{" "}
            <Ext href="https://man7.org/linux/man-pages/man2/pivot_root.2.html">pivot_root(2)</Ext>
          </li>
          <li>
            Kernel docs:{" "}
            <Ext href="https://docs.kernel.org/admin-guide/cgroup-v2.html">cgroup v2</Ext> and{" "}
            <Ext href="https://docs.kernel.org/filesystems/overlayfs.html">overlayfs</Ext>
          </li>
        </ul>
      </footer>
    </div>
  );
}
