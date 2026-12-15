import { describe, expect, it } from "vitest";
import { initialState } from "../domain/initialState";
import { reducer, type Action } from "../domain/reducer";
import { getSnap, liveRows, referencedFiles } from "../domain/selectors";
import type { TableState } from "../domain/types";
import { PITFALLS, buildDemoActions, type PitfallDemo } from "./pitfalls";

function demoOf(id: string): PitfallDemo {
  const demo = PITFALLS.find((p) => p.id === id)?.demo;
  if (!demo) throw new Error("no demo for " + id);
  return demo;
}

function run(state: TableState, actions: Action[]): TableState {
  return actions.reduce(reducer, state);
}

/** A table the reader has already compacted, expired and emptied of rows. */
function workedTable(): TableState {
  const state = run(initialState(), [
    { type: "compact" },
    { type: "expire" },
    { type: "openDelete" },
  ]);
  const file = Object.keys(state.dataFiles)[0];
  const orderIds = state.dataFiles[file].records.map((r) => r.order_id);
  const allPicked = orderIds.reduce(
    (acc, oid) => reducer(acc, { type: "togglePick", oid, file }),
    state,
  );
  return reducer(allPicked, { type: "confirmDelete" });
}

const demos = PITFALLS.flatMap((p) => (p.demo ? [{ id: p.id, demo: p.demo }] : []));

/** The operations of the log entries that running the actions adds. */
function committedOps(start: TableState, actions: Action[]) {
  const end = run(start, actions);
  return end.log.slice(0, end.log.length - start.log.length).map((e) => e.op);
}

describe("pitfall demos", () => {
  it.each(demos)("$id shows its operation from the initial table", ({ demo }) => {
    expect(committedOps(initialState(), demo.actions)).toContain(demo.op);
  });

  it.each(demos)("$id shows its operation from a worked table", ({ demo }) => {
    const start = workedTable();
    // Guard: the worked table really has no live rows left.
    expect(liveRows(start, start.current)).toBe(0);
    expect(committedOps(start, demo.actions)).toContain(demo.op);
  });

  it("the expire demo leaves only the current snapshot and its one compacted file", () => {
    const end = run(initialState(), demoOf("expire").actions);
    expect(end.snapshots).toHaveLength(1);
    expect(Object.keys(end.dataFiles)).toHaveLength(1);
  });

  it("the delete demo writes one delete file", () => {
    const start = initialState();
    const end = run(start, demoOf("merge-on-read").actions);
    expect(Object.keys(end.deleteFiles)).toHaveLength(Object.keys(start.deleteFiles).length + 1);
    expect(end.picker).toBeNull();
  });

  it.each([
    ["the initial table", initialState()],
    [
      "a table evolved twice without a write",
      run(initialState(), [{ type: "evolve" }, { type: "evolve" }]),
    ],
  ])("the partition demo leaves live data files under two specs from %s", (_, start) => {
    const end = run(start, demoOf("partition-evolution").actions);
    const { dfs } = referencedFiles(end, getSnap(end, end.current));
    expect(new Set([...dfs].map((id) => end.dataFiles[id].specId)).size).toBe(2);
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
