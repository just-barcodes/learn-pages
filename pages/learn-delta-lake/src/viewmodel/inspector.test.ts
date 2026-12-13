import { describe, expect, it } from "vitest";
import { initialState } from "../domain/initialState";
import { type Action, reducer } from "../domain/reducer";
import type { DetailLevel, NodeKind, TableState } from "../domain/types";
import { sources } from "../sources";
import { buildInspector } from "./inspector";
import { type Note, STEP_NOTES } from "./notes";

const run = (...actions: Action[]): TableState => actions.reduce(reducer, initialState());

function notesOf(state: TableState): Note[] {
  const m = buildInspector(state);
  if (!m.open) throw new Error("inspector is closed");
  return m.notes;
}

const inspect = (kind: NodeKind, id: string | null): Action => ({ type: "openInspect", kind, id });
const level = (l: DetailLevel): Action => ({ type: "setLevel", level: l });

/** Mask order 1001 with a deletion vector; the first one is x1. */
const dvDelete: Action[] = [
  { type: "setDeleteMode", mode: "dv" },
  { type: "openDelete" },
  { type: "togglePick", oid: 1001, file: "d1" },
  { type: "confirmDelete" },
];

describe("inspector notes", () => {
  it.each([
    ["the table", [inspect("table", null)], sources.actionReconciliation],
    ["a commit", [inspect("version", "0")], sources.deltaLogEntries],
    ["a data file", [inspect("data", "d1")], sources.addAndRemoveFile],
    ["a deletion vector", [...dvDelete, inspect("dv", "x1")], sources.deletionVectors],
    ["a checkpoint", [{ type: "checkpoint" }, inspect("checkpoint", "0")], sources.checkpoints],
  ] as [string, Action[], string][])(
    "links the protocol section for %s",
    (_name, actions, href) => {
      expect(notesOf(run(...actions))[0]).toMatchObject({ tag: "Protocol", link: { href } });
    },
  );

  it("marks the action subset only where the raw JSON is shown", () => {
    const simplified = (l: DetailLevel) =>
      notesOf(run(level(l), inspect("version", "0"))).filter((n) => n.tag === "Simplified");
    expect(simplified("advanced")).toEqual([
      expect.objectContaining({ text: expect.stringContaining("subset of each action") }),
    ]);
    expect(simplified("medium")).toEqual([]);
  });

  it("marks scaled-down sizes on data files", () => {
    expect(notesOf(run(inspect("data", "d1")))).toContainEqual(
      expect.objectContaining({ tag: "Simplified", text: "File sizes are scaled down." }),
    );
  });

  it("says a real deletion vector stores row positions, linked to its format", () => {
    expect(notesOf(run(...dvDelete, inspect("dv", "x1")))).toContainEqual({
      tag: "Simplified",
      text: expect.stringContaining("row positions"),
      link: { label: "Deletion vector format", href: sources.deletionVectorFormat },
    });
  });

  it("states the protocol version a deletion vector needs", () => {
    expect(notesOf(run(...dvDelete, inspect("dv", "x1")))[0].text).toBe(
      "Needs protocol reader 3 / writer 7. Defined in",
    );
  });

  it("gives the default checkpoint interval on a checkpoint", () => {
    expect(notesOf(run({ type: "checkpoint" }, inspect("checkpoint", "0")))).toContainEqual({
      tag: "Simplified",
      text: expect.stringContaining("every 10 commits"),
      link: { label: "delta.checkpointInterval", href: sources.checkpointIntervalDefault },
    });
  });
});

describe("step notes", () => {
  it("gives the default checkpoint interval on a checkpoint step", () => {
    expect(STEP_NOTES.checkpoint).toMatchObject({
      tag: "Simplified",
      text: expect.stringContaining("every 10 commits"),
      link: { href: sources.checkpointIntervalDefault },
    });
  });

  it("gives the default VACUUM retention on a vacuum step", () => {
    expect(STEP_NOTES.vacuum).toMatchObject({
      tag: "Simplified",
      text: expect.stringContaining("The default is 7 days."),
      link: { href: sources.vacuum },
    });
  });
});
