import { describe, expect, it } from "vitest";
import { highlightPolicy, wrapPolicy } from "./highlight";

describe("highlightPolicy", () => {
  it("round-trips the input", () => {
    const text =
      "default-src 'self';\n  script-src 'nonce-abc' https: cdn.example ; report-to csp;";
    expect(
      highlightPolicy(text)
        .map((t) => t.text)
        .join(""),
    ).toBe(text);
  });

  it("types each token", () => {
    const types = highlightPolicy(
      "script-src 'self' 'nonce-a' https: a.example * 'bogus'; report-to csp",
    )
      .filter((t) => t.type !== "plain")
      .map((t) => `${t.type}:${t.text}`);
    expect(types).toEqual([
      "directive:script-src",
      "keyword:'self'",
      "nonce-hash:'nonce-a'",
      "scheme:https:",
      "host:a.example",
      "wildcard:*",
      "invalid:'bogus'",
      "directive:report-to",
      "value:csp",
    ]);
  });

  it("types quoted tokens of other directives as keywords", () => {
    const types = highlightPolicy("Require-Trusted-Types-For 'script'")
      .filter((t) => t.type !== "plain")
      .map((t) => `${t.type}:${t.text}`);
    expect(types).toEqual(["directive:Require-Trusted-Types-For", "keyword:'script'"]);
  });

  it("returns nothing for an empty policy", () => {
    expect(highlightPolicy("")).toEqual([]);
  });
});

describe("highlightPolicy and Unicode spaces", () => {
  it("keeps a no-break space inside its token, as § 2.2.1 does", () => {
    const texts = highlightPolicy("img-src a.example\u00a0b.example").map((t) => t.text);
    expect(texts).toContain("a.example\u00a0b.example");
  });
});

describe("wrapPolicy", () => {
  it("puts each directive on its own line with the given indent", () => {
    expect(wrapPolicy("img-src *; object-src 'none'", "  ")).toBe(
      "img-src *;\n  object-src 'none'",
    );
  });
});
