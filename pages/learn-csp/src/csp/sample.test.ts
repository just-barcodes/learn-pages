import { describe, expect, it } from "vitest";
import { evaluate } from "./evaluate";
import { parsePolicy } from "./policy";
import { NONCE, PAGE_URL, PRESETS, RESOURCES } from "./sample";

const ctx = { pageUrl: PAGE_URL, delivery: "header" as const };

/** Sorted, so that reordering the sample page does not break these tests. */
function blockedBy(presetId: string): string[] {
  const preset = PRESETS.find((p) => p.id === presetId)!;
  const policy = parsePolicy(preset.serializedPolicy);
  return RESOURCES.filter((r) => evaluate(r, policy, ctx).violates)
    .map((r) => r.id)
    .sort();
}

describe("sample page", () => {
  it.each(RESOURCES.filter((r) => r.content !== undefined).map((r) => [r.id, r] as const))(
    "%s has the right SHA-256",
    async (_id, r) => {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(r.content));
      const expected = btoa(String.fromCharCode(...new Uint8Array(digest)));
      expect(r.sha256).toBe(expected);
    },
  );

  it("has unique ids", () => {
    expect(new Set(RESOURCES.map((r) => r.id)).size).toBe(RESOURCES.length);
  });

  it("has only valid URLs", () => {
    const invalid = RESOURCES.filter((r) => r.url !== undefined && !URL.canParse(r.url));
    expect(invalid.map((r) => r.id)).toEqual([]);
  });

  const INLINE_KINDS = new Set(["inline-script", "script-attr", "inline-style", "style-attr"]);

  it("gives every inline resource its content and hash", () => {
    const incomplete = RESOURCES.filter(
      (r) => INLINE_KINDS.has(r.kind) && (r.content === undefined || r.sha256 === undefined),
    );
    expect(incomplete.map((r) => r.id)).toEqual([]);
  });

  it("gives every fetched resource a url", () => {
    const incomplete = RESOURCES.filter(
      (r) => r.kind !== "eval" && !INLINE_KINDS.has(r.kind) && r.url === undefined,
    );
    expect(incomplete.map((r) => r.id)).toEqual([]);
  });

  it("shows the hashed content in each inline snippet", () => {
    const mismatched = RESOURCES.filter(
      (r) => r.content !== undefined && !r.snippet.includes(r.content),
    );
    expect(mismatched.map((r) => r.id)).toEqual([]);
  });

  it("uses a nonce of at least 128 bits", () => {
    expect(atob(NONCE).length).toBeGreaterThanOrEqual(16);
  });
});

describe("presets", () => {
  it("no policy blocks nothing", () => {
    expect(blockedBy("none")).toEqual([]);
  });

  it("a host allowlist lets the injected CDN script through and breaks inline code", () => {
    expect(blockedBy("allowlist")).toEqual(["config", "eval", "onclick", "xss-inline"]);
  });

  it("'unsafe-inline' lets every injected script run", () => {
    expect(blockedBy("unsafe-inline")).toEqual([]);
  });

  it("the strict nonce policy blocks exactly the injected markup and legacy inline code", () => {
    expect(blockedBy("strict")).toEqual(["base", "eval", "onclick", "xss-cdn", "xss-inline"]);
  });

  it("default-src 'none' also blocks inline styles", () => {
    expect(blockedBy("locked")).toEqual([
      "base",
      "eval",
      "inline-style",
      "onclick",
      "style-attr",
      "xss-cdn",
      "xss-inline",
    ]);
  });
});
