import { describe, expect, it } from "vitest";
import { DOCKER_TRACE, PODMAN_TRACE, restartOutcome } from "./trace";
import { renderTree, type ProcNode } from "./tree";

const labels = (node: ProcNode): string[] => [node.label, ...(node.children ?? []).flatMap(labels)];

describe("renderTree", () => {
  it("draws children with pstree-like branches", () => {
    const tree = {
      label: "a",
      children: [{ label: "b", children: [{ label: "c" }] }, { label: "d" }],
    };
    expect(renderTree(tree)).toEqual(["a", "├─ b", "│  └─ c", "└─ d"]);
  });
});

describe("docker trace", () => {
  it("ends with nginx under the shim, with the PID runc init had", () => {
    const initStep = DOCKER_TRACE.find((s) => s.actor === "runc init");
    expect(labels(initStep!.tree)).toContain("runc init (4233)");
    const last = DOCKER_TRACE.at(-1)!;
    const shim = last.tree.children?.find((c) => c.label.startsWith("containerd-shim"));
    expect(shim?.children?.[0].label).toBe("nginx: master process (4233)");
  });

  it("has no runc process once the container runs", () => {
    expect(labels(DOCKER_TRACE.at(-1)!.tree).some((l) => l.startsWith("runc"))).toBe(false);
  });

  it("lights the kernel for the steps that make system calls into it", () => {
    const kernelCalls = [...DOCKER_TRACE, ...PODMAN_TRACE].filter((step) =>
      /clone\(|mount|execve|unshare/.test(step.call),
    );
    expect(kernelCalls).toHaveLength(6);
    for (const step of kernelCalls) expect(step.boxes).toContain("kernel");
  });

  it("never names the kernel as the acting layer", () => {
    for (const step of [...DOCKER_TRACE, ...PODMAN_TRACE]) {
      expect(step.boxes[0]).not.toBe("kernel");
    }
  });
});

describe("podman trace", () => {
  it("ends with no podman process and conmon as nginx's parent", () => {
    const all = labels(PODMAN_TRACE.at(-1)!.tree);
    expect(all.some((l) => l.startsWith("podman"))).toBe(false);
    expect(all).toContain("conmon (5140)");
    expect(all).toContain("nginx: master process (5160)");
  });
});

describe("restartOutcome", () => {
  it("keeps the container with live-restore and drops dockerd from the tree", () => {
    const outcome = restartOutcome(true);
    expect(outcome.survives).toBe(true);
    const all = labels(outcome.tree);
    expect(all).not.toContain("dockerd (930)");
    expect(all).toContain("dockerd (5310)");
    expect(all).toContain("nginx: master process (4233)");
  });

  it("stops the container without live-restore", () => {
    const outcome = restartOutcome(false);
    expect(outcome.survives).toBe(false);
    expect(labels(outcome.tree).some((l) => l.startsWith("nginx"))).toBe(false);
    expect(labels(outcome.tree)).toContain("dockerd (5310)");
  });
});
