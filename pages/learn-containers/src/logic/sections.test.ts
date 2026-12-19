import { describe, expect, it } from "vitest";
import { neighbours, resolveHash } from "./sections";

describe("resolveHash", () => {
  it("opens a section by its id, an anchor's section, or the first section", () => {
    expect(resolveHash("#run")).toEqual({ section: "run", anchor: null });
    expect(resolveHash("#kernel-cgroups")).toEqual({ section: "kernel", anchor: "kernel-cgroups" });
    expect(resolveHash("")).toEqual({ section: "process", anchor: null });
    expect(resolveHash("#nope")).toEqual({ section: "process", anchor: null });
  });

  it.each(["#constructor", "#toString", "#__proto__"])(
    "treats %s as unknown instead of reading Object.prototype",
    (hash) => {
      expect(resolveHash(hash)).toEqual({ section: "process", anchor: null });
    },
  );
});

describe("neighbours", () => {
  it("has no previous section at the start and no next one at the end", () => {
    expect(neighbours("process")).toEqual({ prev: null, next: "run" });
    expect(neighbours("picture")).toEqual({ prev: "pitfalls", next: null });
  });
});
