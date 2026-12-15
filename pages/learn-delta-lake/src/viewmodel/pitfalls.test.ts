import { describe, expect, it } from "vitest";
import { initialState } from "../domain/initialState";
import { reducer, type Action } from "../domain/reducer";
import { liveRowCount } from "../domain/replay";
import type { DeleteMode, TableState } from "../domain/types";
import { PITFALLS, buildDemoActions, type PitfallDemo } from "./pitfalls";

function demoOf(id: string): PitfallDemo {
  const demo = PITFALLS.find((p) => p.id === id)?.demo;
  if (!demo) throw new Error("no demo for " + id);
  return demo;
}

function run(state: TableState, actions: Action[]): TableState {
  return actions.reduce(reducer, state);
}

/** A table the reader has optimized, vacuumed and emptied of rows with the given delete mode. */
function workedTable(mode: DeleteMode): TableState {
  const state = run(initialState(), [
    { type: "optimize" },
    { type: "vacuum" },
    { type: "setLevel", level: "advanced" },
    { type: "setDeleteMode", mode },
    { type: "openDelete" },
  ]);
  const allPicked = Object.values(state.dataFiles).reduce(
    (acc, f) =>
      f.records.reduce(
        (a, r) => reducer(a, { type: "togglePick", oid: r.order_id, file: f.id }),
        acc,
      ),
    state,
  );
  return reducer(allPicked, { type: "confirmDelete" });
}

const demos = PITFALLS.flatMap((p) => (p.demo ? [{ id: p.id, demo: p.demo }] : []));

describe("pitfall demos", () => {
  it.each(demos)("$id ends on its operation from the initial table", ({ demo }) => {
    const end = run(initialState(), demo.actions);
    expect(end.lastStep.op).toBe(demo.op);
    expect(end.lastStep.title).not.toMatch(/^Nothing/);
  });

  // Emptied with deletion vectors, the files stay live with a vector each; with copy-on-write,
  // no file is live.
  const workedStarts = demos.flatMap((d) =>
    (["dv", "cow"] as const).map((mode) => ({ ...d, mode })),
  );

  it.each(workedStarts)(
    "$id ends on its operation from a table emptied with $mode",
    ({ demo, mode }) => {
      const start = workedTable(mode);
      // Guard: the worked table really has no live rows left and deletes in the given mode.
      expect(liveRowCount(start, start.current)).toBe(0);
      expect(start.deleteMode).toBe(mode);
      const end = run(start, demo.actions);
      expect(end.lastStep.op).toBe(demo.op);
      expect(end.lastStep.title).not.toMatch(/^Nothing/);
    },
  );

  it("the delete demo rewrites files with copy-on-write and closes the picker", () => {
    const start = workedTable("dv");
    const end = run(start, demoOf("copy-on-write").actions);
    expect(end.lastStep.title).toMatch(/^Copy-on-write DELETE/);
    expect(Object.keys(end.deletionVectors)).toHaveLength(
      Object.keys(start.deletionVectors).length,
    );
    expect(end.picker).toBeNull();
  });

  it("the vacuum demo deletes files from disk", () => {
    const actions = demoOf("vacuum-time-travel").actions;
    const beforeVacuum = run(initialState(), actions.slice(0, -1));
    const end = reducer(beforeVacuum, actions[actions.length - 1]);
    expect(Object.keys(end.dataFiles).length).toBeLessThan(
      Object.keys(beforeVacuum.dataFiles).length,
    );
  });
});

describe("buildDemoActions", () => {
  const demo: PitfallDemo = { ...demoOf("small-files"), minLevel: "medium" };

  it("raises a lower level to the demo's minimum first", () => {
    expect(buildDemoActions("simple", demo)).toEqual([
      { type: "setLevel", level: "medium" },
      ...demo.actions,
    ]);
  });

  it("keeps an equal level", () => {
    expect(buildDemoActions("medium", demo)).toEqual(demo.actions);
  });

  it("keeps a higher level", () => {
    expect(buildDemoActions("advanced", demo)).toEqual(demo.actions);
  });
});
