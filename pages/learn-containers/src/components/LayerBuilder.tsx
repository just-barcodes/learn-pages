import { useState } from "react";
import {
  DEFAULT_CONTEXT,
  DEFAULT_DOCKERFILE,
  REPO,
  TAG,
  build,
  editFile,
  changeKindOf,
  initialState,
  push,
  touchFile,
  type BuildResult,
  type ContextFile,
  type PushResult,
  type StepResult,
} from "../logic/build";
import { shortId } from "../logic/digest";
import { ActionButton, Code, Simplified } from "./bits";

const initial = initialState();

function layers(n: number): string {
  return `${n} ${n === 1 ? "layer" : "layers"}`;
}

function formatBytes(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} MB`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)} kB`;
  return `${n} B`;
}

const CHANGE_LABEL = { content: "content changed", mtime: "only mtime changed" } as const;

function stepOutcome(step: StepResult): string {
  if (step.kind === "base") {
    return step.layerCount === 0
      ? "empty base, no layers"
      : `base image, ${layers(step.layerCount)}`;
  }
  if (step.kind === "config") return "config only, no layer";
  return step.cached ? "CACHED" : "ran";
}

function tagMessage(pushResult: PushResult): string {
  const currentManifestDigest = pushResult.registry.tags[TAG];
  if (!pushResult.tagMoved) return `The tag ${TAG} still points to the same manifest.`;
  if (pushResult.previousManifestDigest === null)
    return `The tag ${TAG} now points to ${shortId(currentManifestDigest)}.`;
  return `The tag ${TAG} moved from ${shortId(pushResult.previousManifestDigest)} to ${shortId(currentManifestDigest)}.`;
}

/** One short sentence for screen readers after a build or push, instead of the whole table. */
function announcement(lastBuild: BuildResult | null, lastPush: PushResult | null): string {
  if (!lastBuild) return "";
  if (!lastBuild.ok) return `Build failed: ${lastBuild.error}`;
  if (lastPush)
    return `Pushed: uploaded ${lastPush.uploadedLayerCount} of ${layers(lastBuild.image.layers.length)}. ${tagMessage(lastPush)}`;
  const layerSteps = lastBuild.steps.filter((s) => s.kind === "layer");
  const ran = layerSteps.filter((s) => !s.cached).length;
  return `Built: ${ran} of ${layerSteps.length} layer steps ran, the rest came from the cache.`;
}

/** A Dockerfile and build context to edit, a build against the cache, and a push to a registry. */
export function LayerBuilder() {
  const [dockerfile, setDockerfile] = useState(DEFAULT_DOCKERFILE);
  const [context, setContext] = useState<ContextFile[]>(DEFAULT_CONTEXT);
  const [cache, setCache] = useState(initial.cache);
  const [registry, setRegistry] = useState(initial.registry);
  const [lastBuild, setLastBuild] = useState<BuildResult | null>(null);
  const [lastPush, setLastPush] = useState<PushResult | null>(null);
  const canPush = lastBuild?.ok === true && lastPush === null;

  const changeFile = (path: string, applyChange: (file: ContextFile) => ContextFile) =>
    setContext((files) => files.map((f) => (f.path === path ? applyChange(f) : f)));

  const runBuild = () => {
    const buildResult = build(dockerfile, context, cache);
    setCache(buildResult.cache);
    setLastBuild(buildResult);
    setLastPush(null);
  };

  const runPush = () => {
    if (!canPush) return;
    const pushResult = push(lastBuild.image, registry);
    setLastPush(pushResult);
    setRegistry(pushResult.registry);
  };

  const reset = () => {
    setDockerfile(DEFAULT_DOCKERFILE);
    setContext(DEFAULT_CONTEXT);
    setCache(initial.cache);
    setRegistry(initial.registry);
    setLastBuild(null);
    setLastPush(null);
  };

  return (
    <div className="widget builder">
      <div className="builder-inputs">
        <label className="field">
          <span>Dockerfile</span>
          <textarea
            value={dockerfile}
            onChange={(e) => setDockerfile(e.target.value)}
            rows={7}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
        </label>
        <div className="field">
          <span id="ctx-h">Build context</span>
          <ul className="ctx" aria-labelledby="ctx-h">
            {context.map((f) => {
              const original = DEFAULT_CONTEXT.find((o) => o.path === f.path);
              const changeKind = original ? changeKindOf(f, original) : null;
              return (
                <li key={f.path}>
                  <code>{f.path}</code>
                  <span className="ctx-state" aria-live="polite">
                    {changeKind ? CHANGE_LABEL[changeKind] : ""}
                  </span>
                  <span className="ctx-buttons">
                    <button
                      type="button"
                      onClick={() => changeFile(f.path, editFile)}
                      aria-label={`Edit the content of ${f.path}`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => changeFile(f.path, touchFile)}
                      aria-label={`Touch ${f.path}: change only its modification time`}
                    >
                      Touch
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <p className="hint">
        Try: edit <code>site/index.html</code>; touch <code>nginx.conf</code>; edit{" "}
        <code>README.md</code>; move <code>COPY site/</code> above the <code>RUN</code> line; change
        the <code>LABEL</code>. Build after each change, then push.
      </p>
      <div className="trace-buttons">
        <button type="button" onClick={runBuild}>
          docker build -t {REPO}:{TAG} .
        </button>
        <ActionButton available={canPush} hintId="push-hint" onAction={runPush}>
          docker push {REPO}:{TAG}
        </ActionButton>
        <button type="button" onClick={reset}>
          Reset
        </button>
      </div>
      <p id="push-hint" className="visually-hidden">
        Push becomes available after a successful build that is not pushed yet.
      </p>

      <p className="visually-hidden" aria-live="polite">
        {announcement(lastBuild, lastPush)}
      </p>
      <div>
        {lastBuild && !lastBuild.ok && <pre className="code error">ERROR: {lastBuild.error}</pre>}
        {lastBuild?.ok && (
          <table className="plain build-table">
            <caption>Build result</caption>
            <thead>
              <tr>
                <th scope="col">Line</th>
                <th scope="col">Instruction</th>
                <th scope="col">Result</th>
                <th scope="col">Layer</th>
              </tr>
            </thead>
            <tbody>
              {lastBuild.steps.map((s) => (
                <tr
                  key={`${s.line}-${s.text}`}
                  className={s.kind === "layer" && !s.cached ? "is-miss" : ""}
                >
                  <td data-label="Line">{s.line}</td>
                  <td data-label="Instruction">
                    <code>{s.text}</code>
                  </td>
                  <td data-label="Result">{stepOutcome(s)}</td>
                  <td data-label="Layer">
                    {s.kind === "layer" ? <code>{shortId(s.digest)}</code> : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {lastBuild?.ok && (
          <p>
            Image manifest <code>{shortId(lastBuild.image.manifestDigest)}</code>,{" "}
            {layers(lastBuild.image.layers.length)}.
          </p>
        )}
        {lastPush && (
          <>
            <Code>{lastPush.lines.join("\n")}</Code>
            <p>
              Uploaded {lastPush.uploadedLayerCount}{" "}
              {lastPush.uploadedLayerCount === 1 ? "layer" : "layers"} (
              {formatBytes(lastPush.uploadedBytes)}). {tagMessage(lastPush)}
            </p>
          </>
        )}
      </div>
      <Simplified>
        the base layers are the real ones of nginx:1.27; the other digests are stand-ins. A{" "}
        <code>RUN</code> that runs again gets a new digest (new timestamps). A <code>COPY</code>{" "}
        that runs again gets the same one here; a real layer also stores modification times, so a
        touched file gives a new digest when its <code>COPY</code> runs again. File mode and owner
        changes do not change the key here. One build stage only.
      </Simplified>
    </div>
  );
}
