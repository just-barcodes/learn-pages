import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONTEXT,
  DEFAULT_DOCKERFILE,
  NGINX_LAYERS,
  build,
  editFile,
  changeKindOf,
  initialState,
  matchSources,
  parse,
  push,
  touchFile,
  type ContextFile,
} from "./build";

function rebuild(dockerfile: string, context: ContextFile[] = DEFAULT_CONTEXT) {
  const { cache } = initialState();
  const result = build(dockerfile, context, cache);
  if (!result.ok) throw new Error(result.error);
  return result;
}

const cachedFlags = (r: ReturnType<typeof rebuild>) =>
  r.steps.filter((s) => s.kind === "layer").map((s) => s.cached);

const withFile = (path: string, change: Partial<ContextFile>) =>
  DEFAULT_CONTEXT.map((f) => (f.path === path ? { ...f, ...change } : f));

describe("parse", () => {
  it("refuses a COPY without a destination", () => {
    expect(parse("FROM nginx:1.27\nCOPY nginx.conf\n")).toEqual({
      ok: false,
      error: "dockerfile parse error on line 2: COPY requires at least two arguments",
    });
  });

  it("joins continuation lines and skips comments", () => {
    const result = parse(
      "# base\nFROM nginx:1.27\nRUN apt-get update \\\n  && apt-get install -y curl\n",
    );
    expect(result).toEqual({
      ok: true,
      instructions: [
        { line: 2, keyword: "FROM", args: "nginx:1.27", text: "FROM nginx:1.27" },
        {
          line: 3,
          keyword: "RUN",
          args: "apt-get update && apt-get install -y curl",
          text: "RUN apt-get update && apt-get install -y curl",
        },
      ],
    });
  });

  it("drops comment lines inside a continuation, as BuildKit does", () => {
    const result = parse("FROM nginx:1.27\nRUN a \\\n  # why\n  && b\n");
    expect(result.ok && result.instructions.map((s) => s.text)).toEqual([
      "FROM nginx:1.27",
      "RUN a && b",
    ]);
  });

  it("does not let a comment ending in a backslash swallow the next line", () => {
    const result = parse("FROM nginx:1.27\n# note \\\nRUN true\n");
    expect(result.ok && result.instructions.map((s) => s.text)).toEqual([
      "FROM nginx:1.27",
      "RUN true",
    ]);
  });

  it.each(["EXPOSE", "VOLUME", "STOPSIGNAL", "HEALTHCHECK", "SHELL", "ONBUILD", "MAINTAINER"])(
    "refuses %s without an argument",
    (keyword) => {
      expect(parse(`FROM nginx:1.27\n${keyword}\n`)).toEqual({
        ok: false,
        error: `dockerfile parse error on line 2: ${keyword} requires at least one argument`,
      });
    },
  );

  it("refuses a heredoc with a message that says the model leaves it out", () => {
    const result = parse("FROM nginx:1.27\nRUN <<EOF\napt-get update\nEOF\n");
    expect(result).toEqual({
      ok: false,
      error: "line 2: heredocs (<<EOF) are left out of this model; real BuildKit builds them",
    });
  });

  it("reports an unknown instruction with BuildKit's message", () => {
    expect(parse("FROM nginx:1.27\nRUNN true")).toEqual({
      ok: false,
      error: "dockerfile parse error on line 2: unknown instruction: RUNN",
    });
  });

  it("requires FROM first and one stage", () => {
    expect(parse("RUN true").ok).toBe(false);
    expect(parse("ARG V=1\nFROM nginx:1.27").ok).toBe(true);
    expect(parse("FROM nginx:1.27\nFROM nginx:1.27").ok).toBe(false);
  });
});

describe("matchSources", () => {
  it("matches a directory, a file, a glob and the whole context", () => {
    const paths = (src: string) => matchSources(src, DEFAULT_CONTEXT).map((f) => f.path);
    expect(paths("site/")).toEqual(["site/index.html", "site/app.js"]);
    expect(paths("nginx.conf")).toEqual(["nginx.conf"]);
    expect(paths("site/*.js")).toEqual(["site/app.js"]);
    expect(paths(".")).toHaveLength(4);
  });
});

describe("build", () => {
  it("makes layers only for RUN, COPY and ADD, on top of the 7 base layers", () => {
    const r = rebuild(DEFAULT_DOCKERFILE);
    expect(r.steps.map((s) => s.kind)).toEqual(["base", "layer", "layer", "layer", "config"]);
    expect(r.image.layers).toHaveLength(NGINX_LAYERS.length + 3);
    expect(r.image.layers.slice(0, 7).map((l) => l.digest)).toEqual(
      NGINX_LAYERS.map((l) => l.digest),
    );
  });

  it("reuses every step when nothing changed", () => {
    expect(cachedFlags(rebuild(DEFAULT_DOCKERFILE))).toEqual([true, true, true]);
  });

  it("re-runs a COPY whose file contents changed, and every step after it", () => {
    const r = rebuild(
      DEFAULT_DOCKERFILE,
      withFile("nginx.conf", { content: "server { listen 8080; }" }),
    );
    expect(cachedFlags(r)).toEqual([true, false, false]);
  });

  it("ignores a file's modification time", () => {
    const r = rebuild(DEFAULT_DOCKERFILE, withFile("site/app.js", { mtime: 99 }));
    expect(cachedFlags(r)).toEqual([true, true, true]);
  });

  it("ignores files that no COPY names", () => {
    const r = rebuild(DEFAULT_DOCKERFILE, withFile("README.md", { content: "# changed" }));
    expect(cachedFlags(r)).toEqual([true, true, true]);
  });

  it("keys RUN on its text: a changed command re-runs it and everything after", () => {
    const r = rebuild(DEFAULT_DOCKERFILE.replace("install -y", "install -yq"));
    expect(cachedFlags(r)).toEqual([false, false, false]);
  });

  it("gives a re-run RUN step a new digest, and a re-run COPY of the same files the same one", () => {
    const before = rebuild(DEFAULT_DOCKERFILE);
    const after = rebuild(DEFAULT_DOCKERFILE.replace("curl", "curl ca-certificates"));
    const digests = (r: typeof before) =>
      r.steps.filter((s) => s.kind === "layer").map((s) => s.digest);
    expect(digests(after)[0]).not.toBe(digests(before)[0]);
    expect(digests(after).slice(1)).toEqual(digests(before).slice(1));
  });

  it("does not let a LABEL change break the cache of later steps", () => {
    const { cache } = initialState();
    const one = build(`${DEFAULT_DOCKERFILE}LABEL a=1\nRUN true\n`, DEFAULT_CONTEXT, cache);
    if (!one.ok) throw new Error(one.error);
    const two = build(`${DEFAULT_DOCKERFILE}LABEL a=2\nRUN true\n`, DEFAULT_CONTEXT, one.cache);
    expect(two.ok && two.steps.at(-1)).toMatchObject({ kind: "layer", cached: true });
  });

  it("lets an ENV change break the cache of later RUN steps", () => {
    const { cache } = initialState();
    const one = build(`${DEFAULT_DOCKERFILE}ENV A=1\nRUN true\n`, DEFAULT_CONTEXT, cache);
    if (!one.ok) throw new Error(one.error);
    const two = build(`${DEFAULT_DOCKERFILE}ENV A=2\nRUN true\n`, DEFAULT_CONTEXT, one.cache);
    expect(two.ok && two.steps.at(-1)).toMatchObject({ kind: "layer", cached: false });
  });

  it("keeps a later COPY cached after an ENV change, but not after a WORKDIR change", () => {
    const { cache } = initialState();
    const one = build(`${DEFAULT_DOCKERFILE}ENV A=1\nCOPY site/ s/\n`, DEFAULT_CONTEXT, cache);
    if (!one.ok) throw new Error(one.error);
    const env = build(`${DEFAULT_DOCKERFILE}ENV A=2\nCOPY site/ s/\n`, DEFAULT_CONTEXT, one.cache);
    expect(env.ok && env.steps.at(-1)).toMatchObject({ kind: "layer", cached: true });
    const dir = build(
      `${DEFAULT_DOCKERFILE}WORKDIR /x\nCOPY site/ s/\n`,
      DEFAULT_CONTEXT,
      one.cache,
    );
    expect(dir.ok && dir.steps.at(-1)).toMatchObject({ kind: "layer", cached: false });
  });

  it("reads a leading / in a source as the context root", () => {
    expect(matchSources("/nginx.conf", DEFAULT_CONTEXT)).toEqual(
      matchSources("nginx.conf", DEFAULT_CONTEXT),
    );
    expect(matchSources("/nginx.conf", DEFAULT_CONTEXT)).toHaveLength(1);
  });

  it("treats a run of stars like one star", () => {
    // Without collapsing the run, this pattern backtracks for minutes instead of failing fast.
    expect(matchSources(`site/${"*".repeat(40)}.js`, DEFAULT_CONTEXT)).toEqual(
      matchSources("site/*.js", DEFAULT_CONTEXT),
    );
    expect(matchSources(`${"*".repeat(40)}x`, DEFAULT_CONTEXT)).toEqual([]);
  });

  it("gives a COPY to a relative destination a new digest when WORKDIR changes", () => {
    const { cache } = initialState();
    const copy = (dir: string) =>
      build(`${DEFAULT_DOCKERFILE}WORKDIR ${dir}\nCOPY nginx.conf conf/\n`, DEFAULT_CONTEXT, cache);
    const a = copy("/a");
    const b = copy("/b");
    if (!a.ok || !b.ok) throw new Error("build failed");
    expect(a.image.layers.at(-1)!.digest).not.toBe(b.image.layers.at(-1)!.digest);
  });

  it("ignores an ARG before FROM and how the FROM line spells the image", () => {
    const { cache, image } = initialState();
    const r = build(
      `ARG X=2\n${DEFAULT_DOCKERFILE.replace("FROM nginx:1.27", "FROM docker.io/library/nginx:1.27 AS web")}`,
      DEFAULT_CONTEXT,
      cache,
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.steps.filter((s) => s.kind === "layer").every((s) => s.cached)).toBe(true);
    expect(r.image.configDigest).toBe(image.configDigest);
  });

  it("finds the old layers again after an edit is reverted", () => {
    const { cache } = initialState();
    const edited = build(DEFAULT_DOCKERFILE, withFile("nginx.conf", { content: "x" }), cache);
    if (!edited.ok) throw new Error(edited.error);
    const reverted = build(DEFAULT_DOCKERFILE, DEFAULT_CONTEXT, edited.cache);
    expect(
      reverted.ok && reverted.steps.filter((s) => s.kind === "layer").every((s) => s.cached),
    ).toBe(true);
  });

  it("fails when a COPY source does not exist", () => {
    const { cache } = initialState();
    const r = build(
      DEFAULT_DOCKERFILE.replace("COPY site/", "COPY public/"),
      DEFAULT_CONTEXT,
      cache,
    );
    expect(r).toMatchObject({
      ok: false,
      error: 'failed to compute cache key: "/public": not found',
    });
  });
});

describe("push", () => {
  it("first push mounts the base layers and uploads only the own ones", () => {
    const first = build(DEFAULT_DOCKERFILE, DEFAULT_CONTEXT, { entries: {}, buildCount: 0 });
    if (!first.ok) throw new Error(first.error);
    const result = push(first.image, { blobDigests: [], tags: {} });
    expect(result.lines.filter((l) => l.endsWith("Mounted from library/nginx"))).toHaveLength(7);
    expect(result.lines.filter((l) => l.endsWith("Pushed"))).toHaveLength(3);
    expect(result.lines.at(-1)).toMatch(/^1\.4: digest: sha256:[0-9a-f]{64} size: \d+$/);
  });

  it("uploads only the changed layer after a change near the end, and moves the tag", () => {
    const { cache, registry } = initialState();
    const r = build(
      DEFAULT_DOCKERFILE,
      withFile("site/index.html", { content: "<h1>New</h1>" }),
      cache,
    );
    if (!r.ok) throw new Error(r.error);
    const result = push(r.image, registry);
    expect(result.uploadedLayerCount).toBe(1);
    expect(result.lines.filter((l) => l.endsWith("Layer already exists"))).toHaveLength(9);
    expect(result.registry.tags["1.4"]).toBe(r.image.manifestDigest);
    expect(result.tagMoved).toBe(true);
    expect(result.previousManifestDigest).toBe(registry.tags["1.4"]);
  });

  it("mounts the base layers from the repository of whatever FROM names", () => {
    const r = build(DEFAULT_DOCKERFILE.replace("nginx:1.27", "alpine:3.22"), DEFAULT_CONTEXT, {
      entries: {},
      buildCount: 0,
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.steps[0]).toMatchObject({ kind: "base", layerCount: 1 });
    const result = push(r.image, { blobDigests: [], tags: {} });
    expect(result.lines.filter((l) => l.endsWith("Mounted from library/alpine"))).toHaveLength(1);
    expect(result.uploadedLayerCount).toBe(3);
  });

  it.each([
    ["--platform=linux/arm64 nginx:1.27", "library/nginx"],
    ["registry.example:5000/team/app:2", "registry.example:5000/team/app"],
    ["registry.example:5000/app@sha256:abc", "registry.example:5000/app"],
  ])("reads the base repository from FROM %s", (from, repo) => {
    const r = build(DEFAULT_DOCKERFILE.replace("nginx:1.27", from), DEFAULT_CONTEXT, {
      entries: {},
      buildCount: 0,
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.image.baseRepo).toBe(repo);
  });

  it("gives FROM scratch no base layer and nothing to mount", () => {
    const r = build(DEFAULT_DOCKERFILE.replace("nginx:1.27", "scratch"), DEFAULT_CONTEXT, {
      entries: {},
      buildCount: 0,
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.steps[0]).toMatchObject({ kind: "base", layerCount: 0 });
    const result = push(r.image, { blobDigests: [], tags: {} });
    expect(result.lines.some((l) => l.includes("Mounted from"))).toBe(false);
  });

  it("uploads the base layers of an image from another registry instead of mounting them", () => {
    const r = build(
      DEFAULT_DOCKERFILE.replace("nginx:1.27", "ghcr.io/org/base:1"),
      DEFAULT_CONTEXT,
      {
        entries: {},
        buildCount: 0,
      },
    );
    if (!r.ok) throw new Error(r.error);
    const result = push(r.image, { blobDigests: [], tags: {} });
    expect(result.lines.some((l) => l.includes("Mounted from"))).toBe(false);
    expect(result.uploadedLayerCount).toBe(4);
  });

  it("uploads a blob only once when two layers share its digest", () => {
    const r = build(
      `${DEFAULT_DOCKERFILE}COPY nginx.conf /x\nCOPY nginx.conf /x\n`,
      DEFAULT_CONTEXT,
      {
        entries: {},
        buildCount: 0,
      },
    );
    if (!r.ok) throw new Error(r.error);
    const result = push(r.image, { blobDigests: [], tags: {} });
    expect(result.uploadedLayerCount).toBe(4);
    expect(result.lines.filter((l) => l.endsWith("Layer already exists"))).toHaveLength(1);
  });

  it("uploads nothing and keeps the digest when nothing changed", () => {
    const { cache, registry, image } = initialState();
    const r = build(DEFAULT_DOCKERFILE, DEFAULT_CONTEXT, cache);
    if (!r.ok) throw new Error(r.error);
    expect(r.image.manifestDigest).toBe(image.manifestDigest);
    const result = push(r.image, registry);
    expect(result.uploadedLayerCount).toBe(0);
    expect(result.tagMoved).toBe(false);
  });
});

describe("context file changes", () => {
  const file = DEFAULT_CONTEXT[0];

  it("tells a content edit from a touch", () => {
    expect(changeKindOf(file, file)).toBeNull();
    expect(changeKindOf(editFile(file), file)).toBe("content");
    expect(changeKindOf(touchFile(file), file)).toBe("mtime");
  });
});
