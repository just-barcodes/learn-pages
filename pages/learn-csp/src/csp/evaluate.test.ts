import { describe, expect, it } from "vitest";
import type { Resource } from "./evaluate";
import { evaluate } from "./evaluate";
import { parsePolicy } from "./policy";
import { PAGE_URL } from "./sample";

const ctx = { pageUrl: PAGE_URL, delivery: "header" as const };
const base = { id: "r", label: "r", snippet: "", parserInserted: true, injected: false };
const script = (extra: Partial<Resource> = {}): Resource => ({
  ...base,
  kind: "script",
  url: "https://cdn.example/lib.js",
  ...extra,
});
const inline = (extra: Partial<Resource> = {}): Resource => ({
  ...base,
  kind: "inline-script",
  content: "x()",
  sha256: "HASH=",
  ...extra,
});
const check = (policy: string, r: Resource) => evaluate(r, parsePolicy(policy), ctx);

describe("which directive governs", () => {
  it("allows everything when no directive in the fallback list is set", () => {
    const v = check("img-src 'none'", script());
    expect(v).toMatchObject({ violates: false, governing: null });
  });

  it("falls back from script-src-elem to script-src to default-src", () => {
    expect(check("default-src 'none'", script()).governing).toBe("default-src");
    expect(check("default-src 'none'; script-src https:", script())).toMatchObject({
      violates: false,
      governing: "script-src",
      matched: "https:",
    });
    expect(check("script-src https:; script-src-elem 'none'", script())).toMatchObject({
      violates: true,
      governing: "script-src-elem",
    });
  });

  it("does not let default-src cover base-uri or form-action", () => {
    const baseTag: Resource = { ...script(), kind: "base", url: "https://evil.example/" };
    expect(check("default-src 'none'", baseTag)).toMatchObject({
      violates: false,
      governing: null,
    });
    const form: Resource = { ...script(), kind: "form", url: "https://evil.example/" };
    expect(check("default-src 'none'", form).violates).toBe(false);
    expect(check("form-action 'self'", form).violates).toBe(true);
  });
});

describe("external scripts (§ 6.7.1.1)", () => {
  it("a matching nonce allows the script whatever its URL", () => {
    expect(check("script-src 'nonce-abc'", script({ nonce: "abc" }))).toMatchObject({
      violates: false,
      matched: "'nonce-abc'",
    });
    expect(check("script-src 'nonce-abc'", script({ nonce: "abd" })).violates).toBe(true);
    // Nonce values are compared exactly, case included.
    expect(check("script-src 'nonce-abc'", script({ nonce: "ABC" })).violates).toBe(true);
  });

  it("'strict-dynamic' ignores hosts for parser-inserted scripts", () => {
    const v = check("script-src 'strict-dynamic' https://cdn.example 'nonce-abc'", script());
    expect(v.violates).toBe(true);
    expect(v.reason).toMatch(/host, scheme and 'self' sources are ignored/);
  });

  it("'strict-dynamic' allows scripts created by script", () => {
    const v = check("script-src 'strict-dynamic' 'nonce-abc'", script({ parserInserted: false }));
    expect(v).toMatchObject({ violates: false, matched: "'strict-dynamic'" });
  });

  it("'strict-dynamic' also works from default-src", () => {
    const v = check("default-src 'strict-dynamic'", script({ parserInserted: false }));
    expect(v.violates).toBe(false);
  });

  it("without 'strict-dynamic', a host allowlist matches by URL", () => {
    expect(check("script-src https://cdn.example", script()).violates).toBe(false);
    expect(check("script-src 'self'", script()).violates).toBe(true);
  });
});

describe("inline script (§ 6.7.3.3)", () => {
  it("'unsafe-inline' allows every inline script", () => {
    expect(check("script-src 'unsafe-inline'", inline()).violates).toBe(false);
  });

  it("a nonce or hash switches 'unsafe-inline' off", () => {
    const v = check("script-src 'unsafe-inline' 'nonce-abc'", inline());
    expect(v.violates).toBe(true);
    expect(v.reason).toMatch(/'unsafe-inline' is present but ignored/);
    expect(check("script-src 'unsafe-inline' 'sha256-OTHER='", inline()).violates).toBe(true);
  });

  it("'strict-dynamic' switches 'unsafe-inline' off for scripts", () => {
    const v = check("script-src 'unsafe-inline' 'strict-dynamic'", inline());
    expect(v.violates).toBe(true);
    expect(v.reason).toMatch(/ignored, because the list has 'strict-dynamic'/);
  });

  it("'strict-dynamic' leaves 'unsafe-inline' on for styles (§ 6.7.3.2)", () => {
    const style = inline({ kind: "inline-style" });
    expect(check("style-src 'unsafe-inline' 'strict-dynamic'", style).violates).toBe(false);
  });

  it("matches a nonce or a SHA-256 hash", () => {
    expect(check("script-src 'nonce-abc'", inline({ nonce: "abc" })).violates).toBe(false);
    expect(check("script-src 'sha256-HASH='", inline())).toMatchObject({
      violates: false,
      matched: "'sha256-HASH='",
    });
  });

  it("compares SHA-256 only: other algorithms never match here", () => {
    expect(check("script-src 'sha384-HASH='", inline()).violates).toBe(true);
  });

  it("'strict-dynamic' matches an inline script that script created (§ 6.7.3.3)", () => {
    const created = inline({ parserInserted: false });
    expect(check("script-src 'nonce-abc' 'strict-dynamic'", created)).toMatchObject({
      violates: false,
      matched: "'strict-dynamic'",
    });
    expect(check("script-src 'nonce-abc' 'strict-dynamic'", inline()).violates).toBe(true);
  });

  it("is blocked by a list with only hosts", () => {
    expect(check("script-src 'self' https:", inline()).violates).toBe(true);
  });
});

describe("inline style (§ 6.7.3.3)", () => {
  const style = inline({ kind: "inline-style" });
  it("matches a nonce or a SHA-256 hash", () => {
    expect(check("style-src 'nonce-abc'", { ...style, nonce: "abc" }).violates).toBe(false);
    expect(check("style-src 'sha256-HASH='", style).violates).toBe(false);
    expect(check("style-src 'self'", style).violates).toBe(true);
  });
});

describe("event handlers and style attributes", () => {
  const handler = inline({ kind: "script-attr", nonce: "abc" });
  it("cannot use nonces", () => {
    expect(check("script-src 'nonce-abc'", handler).violates).toBe(true);
  });
  it("can use hashes only with 'unsafe-hashes'", () => {
    expect(check("script-src 'sha256-HASH='", handler).violates).toBe(true);
    expect(check("script-src 'unsafe-hashes' 'sha256-HASH='", handler).violates).toBe(false);
  });
  it("are governed by script-src-attr first", () => {
    expect(check("script-src 'none'; script-src-attr 'unsafe-inline'", handler)).toMatchObject({
      violates: false,
      governing: "script-src-attr",
    });
  });
  it("script attributes lose 'unsafe-inline' to 'strict-dynamic' too (§ 6.7.3.2)", () => {
    const onclick = inline({ kind: "script-attr" });
    expect(check("script-src 'unsafe-inline' 'strict-dynamic'", onclick).violates).toBe(true);
  });
  it("style attributes use style-src-attr first", () => {
    const attr = inline({ kind: "style-attr" });
    expect(check("style-src 'none'; style-src-attr 'unsafe-inline'", attr)).toMatchObject({
      violates: false,
      governing: "style-src-attr",
    });
  });
  it("style attributes fall back to style-src", () => {
    const attr = inline({ kind: "style-attr" });
    expect(check("style-src 'self'", attr)).toMatchObject({
      violates: true,
      governing: "style-src",
    });
  });
  it("style attributes can use hashes with 'unsafe-hashes'", () => {
    const attr = inline({ kind: "style-attr" });
    expect(check("style-src 'sha256-HASH='", attr).violates).toBe(true);
    expect(check("style-src 'unsafe-hashes' 'sha256-HASH='", attr).violates).toBe(false);
  });
});

describe("eval (§ 4.4)", () => {
  const ev: Resource = { ...base, kind: "eval", parserInserted: false };
  it("needs 'unsafe-eval' in script-src, then default-src", () => {
    expect(check("script-src 'self'", ev).violates).toBe(true);
    expect(check("script-src 'unsafe-eval'", ev).violates).toBe(false);
    expect(check("default-src 'unsafe-eval'", ev).violates).toBe(false);
  });
  it("ignores script-src-elem", () => {
    expect(check("script-src-elem 'none'", ev)).toMatchObject({ violates: false, governing: null });
  });
});

describe("stylesheets", () => {
  const sheet = script({ kind: "style", url: "https://cdn.example/a.css" });
  it("are allowed by a matching nonce (§ 6.1.14.1)", () => {
    expect(check("style-src 'nonce-abc'", { ...sheet, nonce: "abc" }).violates).toBe(false);
    expect(check("style-src 'nonce-abc'", sheet).violates).toBe(true);
  });
});

describe("workers", () => {
  const worker: Resource = { ...script(), kind: "worker", parserInserted: false };
  it("use the script checks, with 'strict-dynamic', when they fall back to script-src", () => {
    expect(check("script-src 'strict-dynamic'", worker).violates).toBe(false);
  });
  // § 6.2.2.1: worker-src's own pre-request check only matches the URL, and default-src and
  // child-src run that check with their value (§ 6.2.2.1, § 6.1.3.1, § 6.1.1.1).
  it("match by URL only under worker-src, child-src or default-src", () => {
    expect(check("worker-src 'strict-dynamic'", worker).violates).toBe(true);
    expect(check("child-src 'strict-dynamic'", worker).violates).toBe(true);
    expect(check("default-src 'strict-dynamic'", worker).violates).toBe(true);
  });
});

describe("the fallback list of a verdict", () => {
  const states = (policy: string) =>
    check(policy, script()).fallbackList.map((s) => `${s.name}:${s.state}`);
  it("marks the deciding directive and the ones after it", () => {
    expect(states("script-src 'self'")).toEqual([
      "script-src-elem:not-set",
      "script-src:decides",
      "default-src:not-consulted",
    ]);
  });
  it("marks every directive as not set when none is", () => {
    expect(states("img-src 'self'")).toEqual([
      "script-src-elem:not-set",
      "script-src:not-set",
      "default-src:not-set",
    ]);
  });
  it("can be decided by the last directive", () => {
    expect(states("default-src 'self'").at(-1)).toBe("default-src:decides");
  });
});

describe("style overrides", () => {
  const style = inline({ kind: "inline-style", nonce: "abc" });
  it("a nonce switches 'unsafe-inline' off for styles too", () => {
    expect(check("style-src 'unsafe-inline' 'nonce-other'", style).violates).toBe(true);
    expect(check("style-src 'unsafe-inline'", style).violates).toBe(false);
  });
});

describe("hash encodings", () => {
  it("matches a base64url hash against the base64 digest", () => {
    const r = inline({ sha256: "ab+/cd=" });
    expect(check("script-src 'sha256-ab-_cd='", r).violates).toBe(false);
  });
  it("accepts the algorithm prefix in any case", () => {
    expect(check("script-src 'SHA256-HASH='", inline()).violates).toBe(false);
  });
});

describe("reasons", () => {
  it("says when the directive is not set and has no fallback", () => {
    const baseTag: Resource = { ...script(), kind: "base", url: "https://evil.example/" };
    expect(check("default-src 'none'", baseTag).reason).toBe(
      "base-uri is not set, and it has no fallback: default-src does not cover it.",
    );
  });
  it("says when no directive of the fallback list is set", () => {
    expect(check("img-src 'none'", script()).reason).toBe(
      "None of script-src-elem, script-src, default-src is set, so nothing restricts it.",
    );
  });
  const url = "https://cdn.example/lib.js";
  it.each([
    ["script-src", "the list is empty, which means 'none'"],
    ["script-src 'none'", "the list is 'none'"],
    ["script-src 'self' https://a.example", "'self' https://a.example"],
  ])("describes the list of %s", (policy, list) => {
    expect(check(policy, script())).toMatchObject({
      violates: true,
      reason: `${url} matches nothing in script-src (fallback for script-src-elem): ${list}.`,
    });
  });
});

describe("resources without a url", () => {
  it("throws for a URL-based kind without a url", () => {
    expect(() => check("script-src 'self'", script({ url: undefined }))).toThrow(/without a url/);
  });
});
