/**
 * The isolation dial: the running nginx container with some isolation loosened, and what
 * commands inside it see. Outputs are for an example Ubuntu host with AppArmor, shortened.
 * Docker unless `rootless` is set, which switches to rootless Podman (a user namespace).
 */

export type SwitchId =
  "pidHost" | "netHost" | "noMemory" | "noSeccomp" | "capSysAdmin" | "privileged" | "rootless";
export type Settings = Record<SwitchId, boolean>;

/** The kernel mechanisms the stack diagram lists. overlayfs is there too, but no switch changes it. */
export type Mechanism =
  "namespaces" | "cgroups" | "overlayfs" | "capabilities" | "seccomp" | "lsm" | "userns";

export interface Switch {
  id: SwitchId;
  /** What the checkbox shows next to its label. */
  flagText: string;
  /** The flag the switch adds to the command line, if it is a real flag. */
  cliFlag?: string;
  label: string;
}

export const SWITCHES: Switch[] = [
  {
    id: "pidHost",
    flagText: "--pid=host",
    cliFlag: "--pid=host",
    label: "Share the host's PID namespace",
  },
  {
    id: "netHost",
    flagText: "--network=host",
    cliFlag: "--network=host",
    label: "Share the host's network namespace",
  },
  { id: "noMemory", flagText: "no --memory", label: "Drop the memory limit" },
  {
    id: "noSeccomp",
    flagText: "--security-opt seccomp=unconfined",
    cliFlag: "--security-opt seccomp=unconfined",
    label: "Turn off seccomp",
  },
  {
    id: "capSysAdmin",
    flagText: "--cap-add SYS_ADMIN",
    cliFlag: "--cap-add SYS_ADMIN",
    label: "Add one capability",
  },
  { id: "privileged", flagText: "--privileged", cliFlag: "--privileged", label: "Privileged" },
  { id: "rootless", flagText: "podman run (rootless)", label: "Rootless Podman instead of Docker" },
];

export const DEFAULT_SETTINGS: Settings = {
  pidHost: false,
  netHost: false,
  noMemory: false,
  noSeccomp: false,
  capSysAdmin: false,
  privileged: false,
  rootless: false,
};

/** Named starting points: a failed fix, a common misconception, and the rootless default. */
export const PRESETS: { label: string; settings: Settings }[] = [
  {
    label: "Add SYS_ADMIN to mount",
    settings: { ...DEFAULT_SETTINGS, capSysAdmin: true },
  },
  {
    label: "--pid=host to debug",
    settings: { ...DEFAULT_SETTINGS, pidHost: true },
  },
  {
    label: "--privileged",
    settings: { ...DEFAULT_SETTINGS, privileged: true },
  },
  {
    label: "Rootless, privileged, --pid=host",
    settings: { ...DEFAULT_SETTINGS, rootless: true, privileged: true, pidHost: true },
  },
];

export interface Probe {
  cmd: string;
  out: string;
  /** What the output means, in one or two sentences. */
  note: string;
  /** True when the output differs from the default container's. */
  changed: boolean;
}

/** What a probe returns before it is compared with the default container. */
type ProbeOutput = Omit<Probe, "changed">;

const DOCKER_CAPS = "00000000a80425fb";
const PODMAN_CAPS = "00000000800405fb";
const ALL_CAPS = "000001ffffffffff";
/** Docker's defaults plus CAP_SYS_ADMIN (bit 21). */
const DOCKER_CAPS_SYS_ADMIN = "00000000a82425fb";
/** Podman's defaults plus CAP_SYS_ADMIN. */
const PODMAN_CAPS_SYS_ADMIN = "00000000802405fb";

const SECCOMP_MODE_DISABLED = 0;
const SECCOMP_MODE_FILTER = 2;

function ps(s: Settings): ProbeOutput {
  const cmd = "ps -eo pid,comm";
  if (s.pidHost) {
    const [stack, nginxPid] = s.rootless
      ? ["   1500 systemd\n   5140 conmon\n   5160 nginx", 5160]
      : ["    930 dockerd\n   4211 containerd-shim\n   4233 nginx", 4233];
    return {
      cmd,
      out: `    PID COMMAND\n      1 systemd\n      2 kthreadd\n    …\n${stack}\n    …`,
      note: `Every host process is visible with its host PID, and /proc/<pid>/cmdline shows each command line, secrets in arguments included. nginx is ${nginxPid} here: the container no longer has a PID 1 of its own.`,
    };
  }
  return {
    cmd,
    out: "    PID COMMAND\n      1 nginx\n     29 nginx\n     30 nginx\n     31 ps",
    note: "Its own PID namespace: nginx is PID 1, and no host process is visible.",
  };
}

function ipAddr(s: Settings): ProbeOutput {
  const cmd = "ip -br addr";
  if (s.netHost) {
    return {
      cmd,
      out: "lo        UNKNOWN  127.0.0.1/8 ::1/128\nenp3s0    UP       192.168.1.20/24\ndocker0   UP       172.17.0.1/16",
      note: s.rootless
        ? "The host's interfaces, and -p is ignored. nginx runs as your user here, so binding port 80 fails unless the host lowers net.ipv4.ip_unprivileged_port_start."
        : "The host's interfaces. nginx binds port 80 on the host directly, and -p is ignored.",
    };
  }
  if (s.rootless) {
    return {
      cmd,
      out: "lo        UNKNOWN  127.0.0.1/8 ::1/128\nenp3s0    UNKNOWN  192.168.1.20/24",
      note: "Its own network namespace. pasta, the user-mode network helper of rootless Podman, copies the host's address into it; it is not the host's interface.",
    };
  }
  return {
    cmd,
    out: "lo        UNKNOWN  127.0.0.1/8\neth0@if9  UP       172.17.0.2/16",
    note: "Its own network namespace: loopback and one end of a veth pair.",
  };
}

function memory(s: Settings): ProbeOutput {
  const cmd = "cat /sys/fs/cgroup/memory.max";
  if (s.noMemory) {
    return {
      cmd,
      out: "max",
      note: "No limit. A leak grows until the host runs short, then the kernel's OOM killer picks a victim among all host processes.",
    };
  }
  return {
    cmd,
    out: "268435456",
    note: "256 MiB. Past it, the kernel OOM-kills a process in this cgroup only.",
  };
}

/** Facts that several probes depend on, decided once. */
function derivedFacts(s: Settings) {
  return {
    seccompOn: !s.privileged && !s.noSeccomp,
    hasSysAdmin: s.privileged || s.capSysAdmin,
  };
}

function capabilityMask(s: Settings): string {
  if (s.privileged) return ALL_CAPS;
  if (s.rootless) return s.capSysAdmin ? PODMAN_CAPS_SYS_ADMIN : PODMAN_CAPS;
  return s.capSysAdmin ? DOCKER_CAPS_SYS_ADMIN : DOCKER_CAPS;
}

function capsAndSeccomp(s: Settings): ProbeOutput {
  const caps = capabilityMask(s);
  const seccompMode = derivedFacts(s).seccompOn ? SECCOMP_MODE_FILTER : SECCOMP_MODE_DISABLED;
  const capNote = s.privileged
    ? "All capabilities"
    : `${s.rootless ? "Podman's 11" : "Docker's 14"} default capabilities${s.capSysAdmin ? " plus CAP_SYS_ADMIN" : ""}`;
  const scope = s.rootless ? ", valid only inside the user namespace" : "";
  const seccompNote =
    seccompMode === SECCOMP_MODE_FILTER
      ? `a seccomp filter (mode ${SECCOMP_MODE_FILTER})`
      : `no seccomp filter (mode ${SECCOMP_MODE_DISABLED})`;
  return {
    cmd: "grep -E '^(CapEff|Seccomp):' /proc/self/status",
    out: `CapEff:\t${caps}\nSeccomp:\t${seccompMode}`,
    note: `${capNote}${scope}; ${seccompNote}.`,
  };
}

function mountTmpfs(s: Settings): ProbeOutput {
  const cmd = "mount -t tmpfs tmpfs /mnt";
  const mountDeniedOutput = "mount: /mnt: permission denied.";
  const { seccompOn, hasSysAdmin } = derivedFacts(s);
  if (s.rootless) {
    // Rootless Podman applies no AppArmor profile, and its seccomp profile allows mount.
    return hasSysAdmin
      ? {
          cmd,
          out: "",
          note: "Works: the mount namespace belongs to the container's user namespace, where it has CAP_SYS_ADMIN. That is enough for a tmpfs.",
        }
      : {
          cmd,
          out: mountDeniedOutput,
          note: "Denied: CAP_SYS_ADMIN is missing.",
        };
  }
  if (s.privileged) {
    return {
      cmd,
      out: "",
      note: "Works: CAP_SYS_ADMIN is back and no AppArmor profile denies mount.",
    };
  }
  if (hasSysAdmin) {
    return {
      cmd,
      out: mountDeniedOutput,
      note: `Still denied: CAP_SYS_ADMIN is there${seccompOn ? " and seccomp allows mount with it" : ""}, but the AppArmor profile denies mount.`,
    };
  }
  return {
    cmd,
    out: mountDeniedOutput,
    note: seccompOn
      ? "Blocked three ways: CAP_SYS_ADMIN is missing, seccomp refuses mount without it, and the AppArmor profile denies mount."
      : "Still denied without seccomp: the capability CAP_SYS_ADMIN is missing and the AppArmor profile denies mount.",
  };
}

function unshareUser(s: Settings): ProbeOutput {
  const cmd = "unshare --user --map-root-user id";
  const rootIdOutput = "uid=0(root) gid=0(root) groups=0(root)";
  const { seccompOn, hasSysAdmin } = derivedFacts(s);
  if (s.rootless) {
    return {
      cmd,
      out: rootIdOutput,
      note: `Works: ${seccompOn ? "Podman's seccomp profile allows it" : "no seccomp filter applies"}. The new user namespace nests inside the container's, so its root is still uid 1000 on the host.`,
    };
  }
  if (!seccompOn) {
    return {
      cmd,
      out: rootIdOutput,
      note: hasSysAdmin
        ? "Works: no seccomp filter, and CAP_SYS_ADMIN."
        : "Works on hosts that allow unprivileged user namespaces. Inside it the process has every capability and can reach kernel code that is otherwise off-limits; many kernel exploits start here.",
    };
  }
  if (hasSysAdmin) {
    return {
      cmd,
      out: rootIdOutput,
      note: "Works: Docker's seccomp profile allows unshare and clone with namespace flags when the process has CAP_SYS_ADMIN.",
    };
  }
  return {
    cmd,
    out: "unshare: unshare failed: Operation not permitted",
    note: "seccomp blocks new namespaces for a process without CAP_SYS_ADMIN.",
  };
}

function killHost(s: Settings): ProbeOutput {
  const cmd = "kill 930    # dockerd's PID on the host";
  if (!s.pidHost) {
    return {
      cmd,
      out: "bash: kill: (930) - No such process",
      note: "PID 930 does not exist in this PID namespace.",
    };
  }
  if (s.rootless) {
    return {
      cmd,
      out: "bash: kill: (930) - Operation not permitted",
      note: "This example host also runs dockerd. It is visible, but root here is uid 1000 on the host, and its CAP_KILL counts only inside its user namespace.",
    };
  }
  if (s.privileged) {
    return {
      cmd,
      out: "",
      note: "dockerd is killed. uid 0 with CAP_KILL and no AppArmor profile can signal any host process.",
    };
  }
  return {
    cmd,
    out: "bash: kill: (930) - Permission denied",
    note: "uid 0 with CAP_KILL could do it; the AppArmor profile only allows signals to processes in the same profile.",
  };
}

function devices(s: Settings): ProbeOutput {
  const cmd = "ls /dev";
  if (s.privileged) {
    return {
      cmd,
      out: "autofs  console  cpu  fd  full  kmsg  loop0  mem  null  nvme0n1  nvme0n1p1  nvme0n1p2  ptmx  pts  random  shm  tty  tty0  …  urandom  zero",
      note: s.rootless
        ? "The host's devices appear, but opening them is checked against uid 1000 on the host."
        : "Every host device. mount /dev/nvme0n1p2 /mnt now mounts the host's disk: this container is root on the host.",
    };
  }
  return {
    cmd,
    out: "core  fd  full  mqueue  null  ptmx  pts  random  shm  stderr  stdin  stdout  tty  urandom  zero",
    note: "A minimal /dev with no disks.",
  };
}

function uidMap(s: Settings): ProbeOutput {
  const cmd = "cat /proc/self/uid_map";
  if (s.rootless) {
    return {
      cmd,
      out: "         0       1000          1\n         1     100000      65536",
      note: "uid 0 here is uid 1000 on the host; uids 1 to 65536 map to 100000 and up from /etc/subuid.",
    };
  }
  return {
    cmd,
    out: "         0          0 4294967295",
    note: "The identity map: uid 0 here is uid 0 on the host.",
  };
}

const PROBES = [
  ps,
  ipAddr,
  memory,
  capsAndSeccomp,
  mountTmpfs,
  unshareUser,
  killHost,
  devices,
  uidMap,
];

/** What each command inside the container returns with these settings. */
export function probe(settings: Settings): Probe[] {
  return PROBES.map((run) => {
    const now = run(settings);
    const before = run(DEFAULT_SETTINGS);
    return { ...now, changed: now.out !== before.out };
  });
}

/** The kernel mechanisms these settings change: loosened, or for rootless, added. */
export function changedMechanisms(s: Settings): Set<Mechanism> {
  const result = new Set<Mechanism>();
  if (s.pidHost || s.netHost) result.add("namespaces");
  if (s.noMemory) result.add("cgroups");
  const { seccompOn, hasSysAdmin } = derivedFacts(s);
  if (!seccompOn) result.add("seccomp");
  if (hasSysAdmin) result.add("capabilities");
  // Rootless Podman applies no AppArmor profile either.
  if (s.privileged || s.rootless) result.add("lsm");
  if (s.rootless) result.add("userns");
  return result;
}

/** The docker or podman command line for these settings. */
export function commandLine(s: Settings): string {
  const parts = [s.rootless ? "podman run -d --name web" : "docker run -d --name web"];
  const flags = SWITCHES.flatMap((sw) => (s[sw.id] && sw.cliFlag ? [sw.cliFlag] : []));
  if (!s.noMemory) parts.push("--memory 256m");
  parts.push(...flags);
  if (!s.netHost) parts.push("-p 8080:80");
  parts.push("nginx:1.27");
  return parts.join(" ");
}
