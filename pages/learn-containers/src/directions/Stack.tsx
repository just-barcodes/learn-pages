import { useState } from "react";
import { flushSync } from "react-dom";
import {
  AUDIENCE,
  GOALS,
  MENTAL_MODEL,
  OUT_OF_SCOPE,
  SECTIONS,
  TITLE,
  type LayerId,
  type SectionId,
} from "../content";
import { Placeholder } from "../Placeholder";
import { useTrace } from "../useTrace";
import "./stack.css";

interface Layer {
  id: LayerId;
  name: string;
  role: string;
  /** The section a click on this layer opens. */
  opens: SectionId;
  /** Every section that is about this layer; it is marked while one of them is open. In the run section the trace step decides instead. */
  sectionIds: SectionId[];
}

// The Docker path only. A Podman column (podman, conmon, crun) would stand beside it in the build.
const LAYERS: Layer[] = [
  {
    id: "cli",
    name: "docker CLI",
    role: "talks to the Engine API",
    opens: "tools",
    sectionIds: ["tools", "picture"],
  },
  {
    id: "engine",
    name: "dockerd",
    role: "API, builds (BuildKit), networks",
    opens: "tools",
    sectionIds: ["images", "tools", "picture"],
  },
  {
    id: "containerd",
    name: "containerd",
    role: "images, snapshots, tasks",
    opens: "images",
    sectionIds: ["images", "tools", "picture"],
  },
  {
    id: "shim",
    name: "containerd-shim-runc-v2",
    role: "parent of the container, holds stdio",
    opens: "run",
    sectionIds: ["debug", "picture"],
  },
  {
    id: "runc",
    name: "runc",
    role: "reads config.json; its child runc init sets up and execs; runc exits",
    opens: "run",
    sectionIds: ["picture"],
  },
  {
    id: "kernel",
    name: "Linux kernel",
    role: "namespaces · cgroups · overlayfs · caps · seccomp",
    opens: "kernel",
    sectionIds: ["process", "kernel", "debug", "picture"],
  },
];

/** Direction B: the stack diagram is the navigation; the page is read one section at a time. */
export function Stack() {
  const [sectionId, setSectionId] = useState<SectionId>("run");

  /** Opens a section and moves the reader to its heading, which may sit out of view. */
  const openSection = (id: SectionId) => {
    flushSync(() => setSectionId(id));
    const heading = document.getElementById("s-panel-h");
    heading?.scrollIntoView();
    heading?.focus();
  };
  const trace = useTrace();
  const section = SECTIONS.find((s) => s.id === sectionId) ?? SECTIONS[0];
  const showsTrace = sectionId === "run";
  // In the run section the stack follows the trace; elsewhere it marks the section's layers.
  const isMarked = (layer: Layer) =>
    showsTrace ? trace.current.layer === layer.id : layer.sectionIds.includes(sectionId);
  return (
    <main className="dir-stack">
      <header className="s-head">
        <h1>{TITLE}</h1>
        <p className="s-lede">
          <Placeholder label="Draft" />
          {MENTAL_MODEL}
        </p>
        <p className="s-meta">
          <Placeholder label="Draft" />
          For: {AUDIENCE} Leaves out: {OUT_OF_SCOPE}
        </p>
        <h2 className="s-goals-h">After this page you can</h2>
        <ul className="s-goals">
          {GOALS.map((g, i) => (
            <li key={g}>
              <span className="s-goal-n">{i + 1}</span>
              {g}
            </li>
          ))}
        </ul>
      </header>

      <div className="s-body">
        <div className="s-stack" role="group" aria-label="The stack, from CLI to kernel">
          <p className="s-axis">user space</p>
          {LAYERS.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`s-layer s-layer-${l.id}${isMarked(l) ? " is-lit" : ""}`}
              onClick={() => openSection(l.opens)}
            >
              <span className="s-layer-name">{l.name}</span>
              <span className="s-layer-role">{l.role}</span>
              {isMarked(l) && (
                <span className="s-layer-mark">
                  {showsTrace ? "acting now" : "in this section"}
                </span>
              )}
            </button>
          ))}
          <p className="s-axis">one kernel per host</p>
        </div>

        <div>
          <div className="s-tabs" role="group" aria-label="Sections">
            {SECTIONS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === sectionId}
                onClick={() => setSectionId(s.id)}
              >
                {i + 1}. {s.title}
              </button>
            ))}
          </div>
          <section className="s-panel" aria-labelledby="s-panel-h">
            <h2 id="s-panel-h" tabIndex={-1}>
              {section.title}
            </h2>
            <p className="s-panel-goal">{section.goalRefs}</p>
            <p>
              <Placeholder />
              {section.blurb}
            </p>
            {showsTrace && (
              <div className="s-trace">
                <p className="s-note">
                  Interaction sketch: step through <code>docker run</code>; the stack marks the
                  layer that acts. The kernel stays unmarked: it never acts; runc calls into it
                  (clone, pivot_root, execve). Simplified, networking left out, not yet checked
                  against the sources.
                </p>
                <p className="s-trace-step" aria-live="polite">
                  <span>
                    {trace.stepIndex + 1}/{trace.steps.length} {trace.current.actor}
                  </span>{" "}
                  <code>{trace.current.action}</code>
                  <br />
                  {trace.current.stateAfter}
                </p>
                <div className="s-trace-buttons">
                  <button type="button" onClick={trace.prev} aria-disabled={trace.stepIndex === 0}>
                    Previous step
                  </button>
                  <button
                    type="button"
                    onClick={trace.next}
                    aria-disabled={trace.stepIndex === trace.steps.length - 1}
                  >
                    Next step
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      <section className="s-flow" aria-labelledby="s-flow-h">
        <h2 id="s-flow-h">The page flow</h2>
        <ol>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => openSection(s.id)}>
                {s.title}
              </button>{" "}
              <span className="s-flow-goal">{s.goalRefs}</span>
              <p>
                <Placeholder />
                {s.blurb}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
