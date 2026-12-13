import { describe, expect, it } from "vitest";
import { initialState } from "../domain/initialState";
import { reducer, type Action } from "../domain/reducer";
import type { NodeKind, TableState } from "../domain/types";
import { sources } from "../sources";
import { buildInspector, type Note } from "./inspector";

function run(...actions: Action[]): TableState {
  return actions.reduce(reducer, { ...initialState(), level: "advanced" });
}

/** Narrow the inspector model to the grid view, failing loudly otherwise. */
function gridOf(state: TableState) {
  const m = buildInspector(state);
  if (!m.open || m.view !== "grid") throw new Error("expected an open grid view");
  return m;
}

describe("schema evolution projection in the inspector", () => {
  it("backfills an added column as null for files that predate the schema", () => {
    // Add `region` (schema 1), then inspect the original file written under schema 0.
    const s = run({ type: "evolveSchema" }, { type: "openInspect", kind: "data", id: "d1" });
    const grid = gridOf(s);
    const regionIdx = grid.cols.findIndex((c) => c.label === "region");
    expect(regionIdx).toBeGreaterThan(-1);
    expect(grid.rows.every((r) => r.cells[regionIdx].value === "null")).toBe(true);
    expect(grid.subtitle).toContain("schema-v0");
  });

  it("populates the added column for files written under the new schema", () => {
    const s = run(
      { type: "evolveSchema" },
      { type: "append" },
      { type: "openInspect", kind: "data", id: "d3" },
    );
    const grid = gridOf(s);
    const regionIdx = grid.cols.findIndex((c) => c.label === "region");
    expect(grid.rows.every((r) => r.cells[regionIdx].value !== "null")).toBe(true);
  });

  it("relabels a renamed column but keeps the underlying value (field id is stable)", () => {
    // schema 2 renames customer -> customer_name; d1 predates it but still shows its value.
    const s = run(
      { type: "evolveSchema" },
      { type: "evolveSchema" },
      { type: "openInspect", kind: "data", id: "d1" },
    );
    const grid = gridOf(s);
    expect(grid.cols.some((c) => c.label === "customer_name")).toBe(true);
    expect(grid.cols.some((c) => c.label === "customer")).toBe(false);
    const idx = grid.cols.findIndex((c) => c.label === "customer_name");
    // First row (order_id 1001) was generated as customer "Oscorp".
    expect(grid.rows[0].cells[idx].value).toBe("Oscorp");
  });

  it("drops a column from the projection once the schema removes it", () => {
    // schema 3 drops status.
    const s = run(
      { type: "evolveSchema" },
      { type: "evolveSchema" },
      { type: "evolveSchema" },
      { type: "openInspect", kind: "data", id: "d1" },
    );
    const grid = gridOf(s);
    expect(grid.cols.some((c) => c.label === "status")).toBe(false);
  });
});

/** The inspector's notes for the given state, failing loudly if nothing is open. */
function notesOf(state: TableState): Note[] {
  const m = buildInspector(state);
  if (!m.open) throw new Error("expected an open inspector");
  return m.notes;
}

/** Delete the first row of d1 (writing delete file x1 and delete manifest m2), then inspect a node. */
function afterFirstDelete(kind: NodeKind, id: string): Action[] {
  return [
    { type: "openDelete" },
    { type: "togglePick", oid: 1001, file: "d1" },
    { type: "confirmDelete" },
    { type: "openInspect", kind, id },
  ];
}

describe("spec links and simplification notes in the inspector", () => {
  it.each<[string, Action[], string]>([
    ["the table", [{ type: "openInspect", kind: "table", id: null }], sources.scanPlanning],
    ["a metadata file", [{ type: "openInspect", kind: "meta", id: "v2" }], sources.tableMetadata],
    [
      "a manifest list",
      [{ type: "openInspect", kind: "snapshot", id: "s1" }],
      sources.manifestLists,
    ],
    ["a manifest", [{ type: "openInspect", kind: "manifest", id: "m1" }], sources.manifests],
    ["a data file", [{ type: "openInspect", kind: "data", id: "d1" }], sources.v2RowLevelDeletes],
    [
      "a data file under an older schema",
      [{ type: "evolveSchema" }, { type: "openInspect", kind: "data", id: "d1" }],
      sources.columnProjection,
    ],
    ["a delete file", afterFirstDelete("delete", "x1"), sources.positionDeletes],
  ])("links %s to its section of the spec", (_name, actions, href) => {
    expect(notesOf(run(...actions)).find((n) => n.tag === "Table spec")?.link?.href).toBe(href);
  });

  const containing = (text: string) => expect.stringContaining(text);
  it.each<[string, Action[], unknown[]]>([
    [
      "a manifest",
      [{ type: "openInspect", kind: "manifest", id: "m1" }],
      [containing("Avro"), containing("512 MB")],
    ],
    ["a data file", [{ type: "openInspect", kind: "data", id: "d1" }], [containing("512 MB")]],
    [
      "a manifest list",
      [{ type: "openInspect", kind: "snapshot", id: "s1" }],
      [containing("Avro")],
    ],
    // Delete manifests hold delete files, so the 512 MB data-file target does not apply.
    [
      "a delete manifest",
      afterFirstDelete("manifest", "m2"),
      [containing("Avro"), "File sizes are scaled down."],
    ],
  ])("marks what %s simplifies", (_name, actions, expected) => {
    const texts = notesOf(run(...actions))
      .filter((n) => n.tag === "Simplified")
      .map((n) => n.text);
    expect(texts).toEqual(expected);
  });

  it.each([
    ["simple", "come from the snapshot entry in the table metadata"],
    ["medium", "come from the snapshot entry in the table metadata"],
    ["advanced", "Only the manifests come from the manifest list"],
  ] as const)("says where the manifest list facts come from at the %s level", (level, fragment) => {
    const s = reducer(run({ type: "openInspect", kind: "snapshot", id: "s1" }), {
      type: "setLevel",
      level,
    });
    const simplified = notesOf(s).filter((n) => n.tag === "Simplified");
    expect(simplified).toEqual([expect.objectContaining({ text: containing(fragment) })]);
    expect(simplified[0].text).toContain("Avro");
  });

  it("marks the metadata JSON as a subset of the table metadata fields", () => {
    const s = run({ type: "openInspect", kind: "meta", id: "v2" });
    expect(notesOf(s)).toContainEqual(
      expect.objectContaining({
        tag: "Simplified",
        text: expect.stringContaining("subset of the table metadata"),
      }),
    );
  });

  it("names the optional row column with or without the raw JSON, and the manifest-entry fields only with the raw JSON", () => {
    const advanced = notesOf(run(...afterFirstDelete("delete", "x1")));
    const medium = notesOf(
      reducer(run(...afterFirstDelete("delete", "x1")), { type: "setLevel", level: "medium" }),
    );
    const simplified = (notes: Note[]) =>
      notes.filter((n) => n.tag === "Simplified").map((n) => n.text);
    expect(simplified(advanced)).toEqual([
      containing("optional row column"),
      containing("manifest entry"),
    ]);
    expect(simplified(medium)).toEqual([containing("optional row column")]);
  });

  it("links the spec for an expired metadata version too", () => {
    const s = run({ type: "openInspect", kind: "meta", id: "v9" });
    expect(notesOf(s).find((n) => n.tag === "Table spec")?.link?.href).toBe(sources.tableMetadata);
  });

  it("says that v3 replaces position delete files with deletion vectors", () => {
    expect(notesOf(run(...afterFirstDelete("delete", "x1")))).toContainEqual({
      tag: "In v3",
      text: containing("deletion vectors"),
      link: expect.objectContaining({ href: sources.deletionVectors }),
    });
  });
});
