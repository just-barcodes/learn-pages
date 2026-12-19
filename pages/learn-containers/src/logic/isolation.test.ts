import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  PRESETS,
  changedMechanisms,
  commandLine,
  probe,
  type Settings,
} from "./isolation";

const out = (settings: Partial<Settings>, cmdStart: string) =>
  probe({ ...DEFAULT_SETTINGS, ...settings }).find((p) => p.cmd.startsWith(cmdStart))!;

describe("probe", () => {
  it("marks exactly the outputs --pid=host changes", () => {
    const changed = probe({ ...DEFAULT_SETTINGS, pidHost: true })
      .filter((p) => p.changed)
      .map((p) => p.cmd.split(" ")[0]);
    expect(changed).toEqual(["ps", "kill"]);
  });

  it("does not mark an output as changed when only its note differs", () => {
    expect(out({ noSeccomp: true }, "mount").changed).toBe(false);
  });

  it("marks nothing as changed for the default container", () => {
    expect(probe(DEFAULT_SETTINGS).some((p) => p.changed)).toBe(false);
  });

  it("shows host processes with --pid=host, but AppArmor still blocks signals to them", () => {
    expect(out({ pidHost: true }, "ps").out).toContain("systemd");
    expect(out({ pidHost: true }, "kill").out).toContain("Permission denied");
    expect(out({}, "kill").out).toContain("No such process");
  });

  it("says a rootless container on the host network cannot bind port 80 by default", () => {
    expect(out({ netHost: true }, "ip").note).toContain("binds port 80");
    expect(out({ netHost: true, rootless: true }, "ip").note).toContain(
      "ip_unprivileged_port_start",
    );
  });

  it("lets a privileged container with the host PID namespace kill host processes", () => {
    expect(out({ pidHost: true, privileged: true }, "kill").out).toBe("");
  });

  it("keeps a rootless container from signalling host processes even when privileged", () => {
    expect(out({ pidHost: true, privileged: true, rootless: true }, "kill").out).toContain(
      "Operation not permitted",
    );
  });

  it("keeps mount denied when only seccomp is off", () => {
    expect(out({ noSeccomp: true }, "mount").out).toContain("permission denied");
    expect(out({ noSeccomp: true }, "grep").out).toContain("Seccomp:\t0");
    expect(out({ privileged: true }, "mount").out).toBe("");
  });

  it("lets only CAP_SYS_ADMIN or no seccomp create a user namespace under Docker", () => {
    expect(out({}, "unshare").out).toContain("Operation not permitted");
    expect(out({ noSeccomp: true }, "unshare").out).toContain("uid=0");
    expect(out({ capSysAdmin: true }, "unshare").out).toContain("uid=0");
    expect(out({ rootless: true }, "unshare").out).toContain("uid=0");
  });

  it("never credits a seccomp profile once seccomp is off", () => {
    for (const rootless of [false, true]) {
      for (const capSysAdmin of [false, true]) {
        for (const p of probe({ ...DEFAULT_SETTINGS, rootless, capSysAdmin, noSeccomp: true })) {
          expect(p.note).not.toMatch(/seccomp profile/);
        }
      }
    }
  });

  it("shows conmon, not the containerd shim, with --pid=host under rootless Podman", () => {
    expect(out({ pidHost: true, rootless: true }, "ps").out).toContain("conmon");
    expect(out({ pidHost: true, rootless: true }, "ps").out).not.toContain("containerd-shim");
  });

  it("names the profile that actually applies in the unshare note", () => {
    expect(out({ privileged: true }, "unshare").note).toContain("no seccomp filter");
    expect(out({ rootless: true, capSysAdmin: true }, "unshare").note).toContain("Podman's");
  });

  it("keeps mount denied by AppArmor after --cap-add SYS_ADMIN", () => {
    expect(out({ capSysAdmin: true }, "grep").out).toContain("00000000a82425fb");
    expect(out({ capSysAdmin: true }, "mount").out).toContain("permission denied");
    expect(out({ capSysAdmin: true, rootless: true }, "mount").out).toBe("");
  });

  it("shows the capability sets of Docker, Podman and --privileged", () => {
    expect(out({}, "grep").out).toContain("00000000a80425fb");
    expect(out({ rootless: true }, "grep").out).toContain("00000000800405fb");
    expect(out({ privileged: true }, "grep").out).toContain("000001ffffffffff");
  });

  it("keeps the memory limit unless it is dropped, even when privileged", () => {
    expect(out({ privileged: true }, "cat /sys").out).toBe("268435456");
    expect(out({ noMemory: true }, "cat /sys").out).toBe("max");
  });

  it("maps root to an unprivileged host uid only when rootless", () => {
    expect(out({}, "cat /proc").out.trim()).toBe("0          0 4294967295");
    expect(out({ rootless: true }, "cat /proc").out).toContain("1000");
  });
});

describe("changedMechanisms", () => {
  it.each([
    [{ pidHost: true }, ["namespaces"]],
    [{ netHost: true }, ["namespaces"]],
    [{ noMemory: true }, ["cgroups"]],
    [{ noSeccomp: true }, ["seccomp"]],
    [{ capSysAdmin: true }, ["capabilities"]],
    [{ rootless: true }, ["lsm", "userns"]],
  ] as [Partial<Settings>, string[]][])("maps %o to %o", (switches, mechanisms) => {
    expect([...changedMechanisms({ ...DEFAULT_SETTINGS, ...switches })]).toEqual(mechanisms);
  });

  it("names the mechanisms --privileged turns off, but not namespaces or cgroups", () => {
    expect([...changedMechanisms({ ...DEFAULT_SETTINGS, privileged: true })].sort()).toEqual([
      "capabilities",
      "lsm",
      "seccomp",
    ]);
  });
});

describe("PRESETS", () => {
  it("show a failed fix, the host seen from inside, and what privileged does", () => {
    const [sysAdmin, pidHost, privileged, rootless] = PRESETS.map((p) => p.settings);
    expect(out(sysAdmin, "mount").out).toContain("permission denied");
    expect(out(pidHost, "ps").out).toContain("systemd");
    expect(out(privileged, "mount").out).toBe("");
    expect(out(rootless, "kill").out).toContain("Operation not permitted");
  });
});

describe("commandLine", () => {
  it("drops -p with host networking and switches to podman when rootless", () => {
    expect(commandLine({ ...DEFAULT_SETTINGS, netHost: true })).toBe(
      "docker run -d --name web --memory 256m --network=host nginx:1.27",
    );
    expect(commandLine({ ...DEFAULT_SETTINGS, rootless: true })).toMatch(/^podman run/);
  });

  it("drops --memory without a limit and lists flags in switch order", () => {
    expect(
      commandLine({ ...DEFAULT_SETTINGS, noMemory: true, privileged: true, pidHost: true }),
    ).toBe("docker run -d --name web --pid=host --privileged -p 8080:80 nginx:1.27");
  });
});
