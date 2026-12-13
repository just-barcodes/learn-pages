import { describe, expect, it } from "vitest";
import { getDirective, parsePolicy, serializePolicy, tokenize } from "./policy";

describe("parsePolicy", () => {
  it("splits on semicolons and ASCII whitespace and lowercases names", () => {
    const p = parsePolicy("Script-SRC 'self'  https://a.example ;\n img-src  * ;;");
    expect(p.directives).toEqual([
      { name: "script-src", value: ["'self'", "https://a.example"] },
      { name: "img-src", value: ["*"] },
    ]);
  });

  it("keeps the first of two directives with the same name", () => {
    const p = parsePolicy("script-src 'none'; script-src *");
    expect(p.directives).toEqual([{ name: "script-src", value: ["'none'"] }]);
  });

  it("drops a directive that contains non-ASCII characters", () => {
    const p = parsePolicy("script-src ‘self’; img-src 'self'");
    expect(p.directives.map((d) => d.name)).toEqual(["img-src"]);
  });

  it("keeps a directive with an empty value", () => {
    expect(parsePolicy("object-src").directives).toEqual([{ name: "object-src", value: [] }]);
  });
});

describe("getDirective", () => {
  const p = parsePolicy("frame-ancestors 'none'; report-uri /r; sandbox; img-src 'self'");
  it.each([
    { name: "frame-ancestors", value: ["'none'"] },
    { name: "report-uri", value: ["/r"] },
    { name: "sandbox", value: [] },
  ])("ignores $name in a <meta> policy", (directive) => {
    expect(getDirective(p, directive.name, "header")).toEqual(directive);
    expect(getDirective(p, directive.name, "meta")).toBeUndefined();
  });
  it("keeps other directives in a <meta> policy", () => {
    expect(getDirective(p, "img-src", "meta")).toEqual({ name: "img-src", value: ["'self'"] });
  });
});

describe("tokenize", () => {
  it("returns nothing for an empty or blank policy", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize("  ;\t; ")).toEqual([]);
  });
  it("trims a long whitespace run in linear time", () => {
    const text = `img-src${" ".repeat(100_000)}x *`;
    expect(tokenize(text)[0].value).toEqual(["x", "*"]);
  });
  it("strips ASCII whitespace only: a no-break space makes the directive non-ASCII", () => {
    expect(tokenize("\u00a0object-src 'none'")[0].dropReason).toBe("non-ascii");
  });
  it("marks the second directive of a name as a duplicate", () => {
    expect(tokenize("img-src *; IMG-SRC 'none'").map((t) => t.dropReason)).toEqual([
      null,
      "duplicate",
    ]);
  });
});

describe("serializePolicy", () => {
  it("joins directives with '; '", () => {
    expect(serializePolicy(parsePolicy("img-src  *;object-src"))).toBe("img-src *; object-src");
  });
});
