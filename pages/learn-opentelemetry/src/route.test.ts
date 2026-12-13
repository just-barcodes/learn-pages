import { describe, expect, it } from "vitest";
import { sectionFromHash } from "./route";

describe("sectionFromHash", () => {
  it("reads a section id with or without a leading slash", () => {
    expect(sectionFromHash("#context")).toBe("context");
    expect(sectionFromHash("#/sampling")).toBe("sampling");
  });

  it("falls back to the first section", () => {
    expect(sectionFromHash("")).toBe("request");
    expect(sectionFromHash("#nope")).toBe("request");
  });
});
