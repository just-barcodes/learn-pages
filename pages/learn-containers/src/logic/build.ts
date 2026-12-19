import { fakeDigest, shortId } from "./digest";

/**
 * A model of a BuildKit build and a docker push, for one stage.
 *
 * Simplified on purpose:
 * - Digests are stand-ins (see digest.ts), except those of the nginx:1.27 base layers.
 * - A RUN step that runs again gets a new layer digest (new timestamps, maybe newer packages).
 *   A COPY step that runs again with the same files gets the same digest. Real builds
 *   only do that when timestamps are pinned, for example with SOURCE_DATE_EPOCH.
 * - WORKDIR is treated as config only; BuildKit also creates the directory if it is missing.
 * - Heredocs (RUN <<EOF) are refused with an explicit message.
 */

export interface ContextFile {
  path: string;
  content: string;
  /** Modification time. BuildKit leaves it out of the cache checksum. */
  mtime: number;
}

export interface BaseLayer {
  digest: string;
  size: number;
}

/** nginx:1.27 for linux/amd64, as the registry serves it (manifest sha256:fafd5f55…). */
export const NGINX_LAYERS: BaseLayer[] = [
  {
    digest: "sha256:dad67da3f26bce15939543965e09c4059533b025f707aad72ed3d3f3a09c66f8",
    size: 28230129,
  },
  {
    digest: "sha256:3b00567da96412a0298328fad6b96aadd3bc9ca97e6683534da152b0b9e8a977",
    size: 44151007,
  },
  { digest: "sha256:56b81cfa547d78176e719c9cd387e35fbd95ce6e8500efb26d9fbcbac4dbc4f6", size: 628 },
  { digest: "sha256:1bc5dc8b475d9de62c94cf69a139df17aaf7fe7bac76b5133d8048a058fb3c3b", size: 956 },
  { digest: "sha256:979e6233a40af9a51ee2c9894bd42ebf78a79c87cbed70cc6a3840a0952f3d57", size: 405 },
  { digest: "sha256:d2a7ba8dbfee4f222961ad1449648ab46a6cea044e4cfb374450325ecee8f67f", size: 1211 },
  { digest: "sha256:32e44235e1d55a34be577baa12271f067c0bf79ba4e1ca4e6ec484424540132a", size: 1399 },
];

export const DEFAULT_DOCKERFILE = `FROM nginx:1.27
RUN apt-get update && apt-get install -y --no-install-recommends curl
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY site/ /usr/share/nginx/html/
LABEL org.opencontainers.image.version="1.4"
`;

export const DEFAULT_CONTEXT: ContextFile[] = [
  { path: "nginx.conf", content: "server { listen 80; root /usr/share/nginx/html; }", mtime: 1 },
  { path: "site/index.html", content: "<h1>Status</h1><script src=app.js></script>", mtime: 1 },
  { path: "site/app.js", content: "fetch('/api/status').then(render)", mtime: 1 },
  { path: "README.md", content: "# site", mtime: 1 },
];

/** The Dockerfile instructions BuildKit recognises. */
const DOCKERFILE_KEYWORDS = new Set([
  "FROM",
  "RUN",
  "COPY",
  "ADD",
  "ENV",
  "ARG",
  "WORKDIR",
  "USER",
  "LABEL",
  "EXPOSE",
  "CMD",
  "ENTRYPOINT",
  "STOPSIGNAL",
  "HEALTHCHECK",
  "VOLUME",
  "SHELL",
  "ONBUILD",
  "MAINTAINER",
]);
/** Sizes for the layers and blobs this model makes up. */
const UNKNOWN_BASE_IMAGE_SIZE = 30_000_000;
const RUN_LAYER_SIZE = 4_900_000;
const COPY_LAYER_OVERHEAD = 200;
const CONFIG_BLOB_BASE_SIZE = 7000;

/** Instructions that change what later RUN steps see, so they enter later cache keys. */
const RUN_CONTEXT_KEYWORDS = new Set(["ENV", "ARG", "WORKDIR", "USER", "SHELL"]);

export interface Instruction {
  line: number;
  keyword: string;
  args: string;
  text: string;
}

export type ParseResult = { ok: true; instructions: Instruction[] } | { ok: false; error: string };

/** How many arguments (flags not counted) an instruction needs at least. */
const MIN_ARGS: Record<string, number> = {
  FROM: 1,
  RUN: 1,
  CMD: 1,
  ENTRYPOINT: 1,
  COPY: 2,
  ADD: 2,
  ENV: 1,
  ARG: 1,
  WORKDIR: 1,
  USER: 1,
  LABEL: 1,
  EXPOSE: 1,
  VOLUME: 1,
  STOPSIGNAL: 1,
  HEALTHCHECK: 1,
  SHELL: 1,
  ONBUILD: 1,
  MAINTAINER: 1,
};

/** A heredoc such as RUN <<EOF, which this model does not parse. */
const HEREDOC = /<<-?["']?[A-Za-z_]/;

const isCommentOrBlank = (line: string) => line === "" || line.startsWith("#");

export function parse(dockerfile: string): ParseResult {
  const instructions: Instruction[] = [];
  const lines = dockerfile.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const start = i;
    let text = lines[i].trim();
    // BuildKit drops comment lines before it joins continuations, also inside one.
    if (isCommentOrBlank(text)) continue;
    while (text.endsWith("\\") && i + 1 < lines.length) {
      i++;
      const next = lines[i].trim();
      if (isCommentOrBlank(next)) continue;
      text = `${text.slice(0, -1).trimEnd()} ${next}`;
    }
    const match = /^(\S+)\s*(.*)$/.exec(text);
    if (!match) continue;
    const keyword = match[1].toUpperCase();
    if (!DOCKERFILE_KEYWORDS.has(keyword)) {
      return {
        ok: false,
        error: `dockerfile parse error on line ${start + 1}: unknown instruction: ${match[1]}`,
      };
    }
    if (HEREDOC.test(match[2])) {
      return {
        ok: false,
        error: `line ${start + 1}: heredocs (<<EOF) are left out of this model; real BuildKit builds them`,
      };
    }
    const needed = MIN_ARGS[keyword] ?? 0;
    const given = splitArgs(match[2]).filter((w) => !w.startsWith("--")).length;
    if (given < needed) {
      return {
        ok: false,
        error: `dockerfile parse error on line ${start + 1}: ${keyword} requires at least ${needed === 1 ? "one argument" : "two arguments"}`,
      };
    }
    instructions.push({ line: start + 1, keyword, args: match[2], text: `${keyword} ${match[2]}` });
  }
  const first = instructions.find((s) => s.keyword !== "ARG");
  if (!first || first.keyword !== "FROM") {
    return { ok: false, error: "the Dockerfile must start with FROM (ARG may come before it)" };
  }
  if (instructions.filter((s) => s.keyword === "FROM").length > 1) {
    return { ok: false, error: "this model builds one stage; multi-stage builds are left out" };
  }
  return { ok: true, instructions };
}

interface StepLine {
  line: number;
  text: string;
}

/** One Dockerfile instruction in a build: the base image, a step that makes a layer, or config only. */
export type StepResult = StepLine &
  (
    | { kind: "base"; layerCount: number }
    | { kind: "layer"; cached: boolean; digest: string }
    | { kind: "config" }
  );

export interface Layer {
  digest: string;
  size: number;
  /** Where the layer comes from: the base image or this Dockerfile. */
  origin: "base" | "own";
}

export interface Image {
  layers: Layer[];
  /** The repository the base image comes from, such as library/nginx. */
  baseRepo: string;
  configDigest: string;
  configSize: number;
  manifest: string;
  manifestDigest: string;
}

export interface BuildCache {
  /** Cache key to layer digest and size, from every build so far. */
  entries: Record<string, { digest: string; size: number }>;
  /** How many builds ran; a re-run RUN step uses it to get a new digest. */
  buildCount: number;
}

export const EMPTY_CACHE: BuildCache = { entries: {}, buildCount: 0 };

export type BuildResult =
  | { ok: true; steps: StepResult[]; image: Image; cache: BuildCache }
  | { ok: false; error: string; cache: BuildCache };

/** The image a FROM line names, skipping flags such as --platform. */
function baseImageName(fromArgs: string): string {
  const image = fromArgs.split(/\s+/).find((token) => !token.startsWith("--")) ?? "";
  return image.replace(/^docker\.io\//, "");
}

function baseLayers(fromArgs: string): BaseLayer[] {
  const name = baseImageName(fromArgs);
  if (name === "nginx:1.27" || name === "library/nginx:1.27") return NGINX_LAYERS;
  // scratch is the empty base: no layers, nothing to pull or mount.
  if (name === "scratch") return [];
  return [{ digest: fakeDigest(`base:${name}`), size: UNKNOWN_BASE_IMAGE_SIZE }];
}

/** The repository a base image comes from: nginx:1.27 is library/nginx on Docker Hub. */
function baseRepoOf(fromArgs: string): string {
  // Strip the digest, or a tag after the last "/", so a registry port (host:5000/app) stays.
  const repo = baseImageName(fromArgs).replace(/(@.*|:[^/]*)$/, "");
  return repo.includes("/") ? repo : `library/${repo}`;
}

function globToRegExp(pattern: string): RegExp {
  // A run of stars means the same as one; collapsing it keeps the match from backtracking.
  const escaped = pattern
    .replace(/\*+/g, "*")
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, "[^/]*")
    .replace(/\?/g, "[^/]");
  return new RegExp(`^${escaped}$`);
}

/** Strips a leading ./ or / and a trailing / from a COPY or ADD source: both name the context root. */
function normalizeSource(source: string): string {
  return source.replace(/^(\.\/|\/)+/, "").replace(/\/$/, "");
}

/** The context files a COPY or ADD source names. */
export function matchSources(source: string, context: ContextFile[]): ContextFile[] {
  const src = normalizeSource(source);
  if (src === "." || src === "") return context;
  const re = globToRegExp(src);
  return context.filter((f) => re.test(f.path) || f.path.startsWith(`${src}/`));
}

function splitArgs(args: string): string[] {
  return args.split(/\s+/).filter((a) => a !== "");
}

interface LayerKey {
  key: string;
  /** For COPY and ADD: what the layer contains, which decides its digest here. */
  contentId: string | null;
  size: number;
}

/**
 * The cache key of a RUN, COPY or ADD step: its parent's key and the step. RUN adds the ENV, ARG,
 * WORKDIR, USER and SHELL instructions seen so far; COPY and ADD add only the WORKDIR, which moves
 * a relative destination, and the files.
 */
function layerKey(
  ins: Instruction,
  parentKey: string,
  runContext: string,
  workdir: string,
  context: ContextFile[],
): LayerKey | { error: string } {
  if (ins.keyword === "RUN") {
    return {
      key: fakeDigest(`${parentKey}|RUN ${ins.args}|${runContext}`),
      contentId: null,
      size: RUN_LAYER_SIZE,
    };
  }
  const words = splitArgs(ins.args);
  const parts = words.filter((a) => !a.startsWith("--"));
  const flags = words.filter((a) => a.startsWith("--"));
  const dest = parts.at(-1) ?? "";
  const files: ContextFile[] = [];
  for (const src of parts.slice(0, -1)) {
    const found = matchSources(src, context);
    if (found.length === 0) {
      return {
        error: `failed to compute cache key: "/${normalizeSource(src)}": not found`,
      };
    }
    files.push(...found);
  }
  // The checksum covers paths and contents, not modification times.
  const checksum = files.map((f) => `${f.path}:${fakeDigest(f.content)}`).join(",");
  // A relative destination resolves against the WORKDIR, so the files land somewhere else.
  const target = dest.startsWith("/") ? dest : `${workdir}|${dest}`;
  const contentId = `${ins.keyword}|${target}|${flags.join(" ")}|${checksum}`;
  return {
    key: fakeDigest(`${parentKey}|${contentId}`),
    contentId,
    size: COPY_LAYER_OVERHEAD + files.reduce((n, f) => n + f.content.length, 0),
  };
}

/** Runs a build against the cache, the way BuildKit decides what to reuse. */
export function build(dockerfile: string, context: ContextFile[], cache: BuildCache): BuildResult {
  const parsed = parse(dockerfile);
  if (!parsed.ok) return { ok: false, error: parsed.error, cache };

  const buildNumber = cache.buildCount + 1;
  const entries = { ...cache.entries };
  const steps: StepResult[] = [];
  const layers: Layer[] = [];
  const configInstructions: string[] = [];
  let baseRepo = "";
  let parentKey = "";
  let runContext = "";
  let workdir = "";

  for (const ins of parsed.instructions) {
    if (ins.keyword === "FROM") {
      const base = baseLayers(ins.args);
      for (const l of base) layers.push({ ...l, origin: "base" });
      baseRepo = baseRepoOf(ins.args);
      // Keyed on the resolved image, not the line's text.
      parentKey = fakeDigest(`FROM ${base.map((l) => l.digest).join(",")}`);
      steps.push({ line: ins.line, text: ins.text, kind: "base", layerCount: base.length });
      continue;
    }
    if (ins.keyword === "RUN" || ins.keyword === "COPY" || ins.keyword === "ADD") {
      const keyed = layerKey(ins, parentKey, runContext, workdir, context);
      if ("error" in keyed) return { ok: false, error: keyed.error, cache };
      const { key, contentId, size } = keyed;
      const hit = entries[key];
      const produced = hit ?? {
        digest: fakeDigest(contentId ?? `${key}|run ${buildNumber}`),
        size,
      };
      entries[key] = produced;
      layers.push({ ...produced, origin: "own" });
      steps.push({
        line: ins.line,
        text: ins.text,
        kind: "layer",
        cached: hit !== undefined,
        digest: produced.digest,
      });
      parentKey = key;
      continue;
    }
    if (parentKey === "") {
      // An ARG before FROM belongs to no stage: it changes no key and no config.
      steps.push({ line: ins.line, text: ins.text, kind: "config" });
      continue;
    }
    if (RUN_CONTEXT_KEYWORDS.has(ins.keyword)) runContext += `|${ins.text}`;
    if (ins.keyword === "WORKDIR") workdir += `|${ins.args}`;
    configInstructions.push(ins.text);
    steps.push({ line: ins.line, text: ins.text, kind: "config" });
  }

  const configDigest = fakeDigest(
    JSON.stringify({ configInstructions, diffIds: layers.map((l) => l.digest) }),
  );
  const configSize = CONFIG_BLOB_BASE_SIZE + configInstructions.join("").length;
  const manifest = JSON.stringify(
    {
      schemaVersion: 2,
      mediaType: "application/vnd.oci.image.manifest.v1+json",
      config: {
        mediaType: "application/vnd.oci.image.config.v1+json",
        digest: configDigest,
        size: configSize,
      },
      layers: layers.map((l) => ({
        mediaType: "application/vnd.oci.image.layer.v1.tar+gzip",
        digest: l.digest,
        size: l.size,
      })),
    },
    null,
    2,
  );
  return {
    ok: true,
    steps,
    image: {
      layers,
      baseRepo,
      configDigest,
      configSize,
      manifest,
      manifestDigest: fakeDigest(manifest),
    },
    cache: { entries, buildCount: buildNumber },
  };
}

export interface Registry {
  /** Digests of the blobs in the repository you push to. */
  blobDigests: string[];
  /** Tag to manifest digest. */
  tags: Record<string, string>;
}

export const REPO = "myorg/site";
export const TAG = "1.4";

export interface PushResult {
  lines: string[];
  registry: Registry;
  uploadedLayerCount: number;
  /** Bytes sent: only the blobs the registry lacked. */
  uploadedBytes: number;
  /** What the tag pointed to before this push, if anything. */
  previousManifestDigest: string | null;
  tagMoved: boolean;
}

/** Whether a repository is on Docker Hub, the registry this push goes to. */
function onDockerHub(repo: string): boolean {
  const first = repo.split("/")[0];
  return !(first.includes(".") || first.includes(":") || first === "localhost");
}

/**
 * docker push myorg/site:1.4. Docker Hub already has every base image there, so base layers the
 * repository lacks are mounted from the base image's repository. A mount cannot cross registries,
 * so the layers of a base from another registry are uploaded.
 */
export function push(image: Image, registry: Registry): PushResult {
  const registryBlobDigests = new Set(registry.blobDigests);
  const lines = [`The push refers to repository [docker.io/${REPO}]`];
  let uploadedLayerCount = 0;
  let uploadedBytes = 0;
  for (const layer of [...image.layers].reverse()) {
    const id = shortId(layer.digest);
    if (registryBlobDigests.has(layer.digest)) {
      lines.push(`${id}: Layer already exists`);
    } else if (layer.origin === "base" && onDockerHub(image.baseRepo)) {
      lines.push(`${id}: Mounted from ${image.baseRepo}`);
    } else {
      lines.push(`${id}: Pushed`);
      uploadedLayerCount += 1;
      uploadedBytes += layer.size;
    }
    // A second layer with the same digest is the same blob: it is already there.
    registryBlobDigests.add(layer.digest);
  }
  if (!registryBlobDigests.has(image.configDigest)) uploadedBytes += image.configSize;
  lines.push(`${TAG}: digest: ${image.manifestDigest} size: ${image.manifest.length}`);
  const blobDigests = [
    ...new Set([...registry.blobDigests, ...image.layers.map((l) => l.digest), image.configDigest]),
  ];
  const previousManifestDigest = registry.tags[TAG] ?? null;
  return {
    lines,
    registry: { blobDigests, tags: { ...registry.tags, [TAG]: image.manifestDigest } },
    uploadedLayerCount,
    uploadedBytes,
    previousManifestDigest,
    tagMoved: previousManifestDigest !== image.manifestDigest,
  };
}

/** The state before the reader does anything: one build, pushed as myorg/site:1.4. */
export function initialState(): { cache: BuildCache; image: Image; registry: Registry } {
  const first = build(DEFAULT_DOCKERFILE, DEFAULT_CONTEXT, EMPTY_CACHE);
  if (!first.ok) throw new Error(first.error);
  const pushed = push(first.image, { blobDigests: [], tags: {} });
  return { cache: first.cache, image: first.image, registry: pushed.registry };
}

/** Edit a context file: new content, and a new modification time as any editor sets. */
export function editFile(file: ContextFile): ContextFile {
  return { ...file, content: `${file.content}\n/* edit ${file.mtime} */`, mtime: file.mtime + 1 };
}

/** Touch a context file: a new modification time, the same content. */
export function touchFile(file: ContextFile): ContextFile {
  return { ...file, mtime: file.mtime + 1 };
}

/** How a context file differs from its original: content (which the cache sees) or only mtime. */
export function changeKindOf(file: ContextFile, original: ContextFile): "content" | "mtime" | null {
  if (file.content !== original.content) return "content";
  if (file.mtime !== original.mtime) return "mtime";
  return null;
}
