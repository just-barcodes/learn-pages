import { describe, expect, it } from "vitest";
import { fallbackDirectiveNames, governedInlineTypes } from "./directives";

describe("fallback lists (§ 6.8.3)", () => {
  it.each([
    ["script-src-elem", ["script-src-elem", "script-src", "default-src"]],
    ["style-src", ["style-src", "default-src"]],
    ["style-src-attr", ["style-src-attr", "style-src", "default-src"]],
    ["worker-src", ["worker-src", "child-src", "script-src", "default-src"]],
    ["frame-src", ["frame-src", "child-src", "default-src"]],
    ["img-src", ["img-src", "default-src"]],
    ["base-uri", ["base-uri"]],
    ["form-action", ["form-action"]],
    ["frame-ancestors", ["frame-ancestors"]],
  ])("%s", (name, names) => {
    expect(fallbackDirectiveNames(name)).toEqual(names);
  });
});

describe("governedInlineTypes", () => {
  it.each([
    ["script-src", ["script-src"], ["script"]],
    ["script-src-attr", ["script-src-attr"], ["script"]],
    ["style-src-elem", ["style-src-elem"], ["style"]],
    ["default-src", ["default-src"], ["script", "style"]],
    ["default-src", ["default-src", "style-src"], ["script"]],
    ["default-src", ["default-src", "script-src", "style-src"], []],
    ["script-src", ["script-src", "script-src-elem"], ["script"]],
    ["img-src", ["img-src"], []],
  ])("%s with %j set governs inline %j", (name, set, types) => {
    expect(governedInlineTypes(name, new Set(set))).toEqual(types);
  });
});
