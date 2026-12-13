import { describe, expect, it } from "vitest";
import {
  classify,
  hashValue,
  hasKeyword,
  isNoneList,
  nonceValue,
  unsafeInlineOverride,
} from "./expression";

describe("classify", () => {
  it.each([
    ["*", "wildcard"],
    ["'self'", "keyword"],
    ["'SELF'", "keyword"],
    ["'nonce-abc+/_-=='", "nonce"],
    ["'sha256-abc='", "hash"],
    ["'NONCE-abc'", "nonce"],
    ["'SHA256-abc='", "hash"],
    ["'unsafe-webtransport-hashes'", "keyword"],
    ["https:", "scheme"],
    ["self", "host"],
    ["*.example.com", "host"],
    ["https://example.com:8443/js/", "host"],
    ["'nonce-'", "invalid"],
    ["https://", "invalid"],
  ])("%s is %s", (expression, kind) => {
    expect(classify(expression)).toBe(kind);
  });
});

describe("hashValue", () => {
  it.each([
    ["normalizes base64url to base64", "'sha256-ab-_cd='", "ab+/cd="],
    ["lowercases the algorithm and keeps the value", "'SHA256-abc='", "abc="],
  ])("%s", (_name, expression, value) => {
    expect(hashValue(expression)).toEqual({ algorithm: "sha256", value });
  });
});

describe("nonceValue", () => {
  it("accepts any case of the prefix and keeps the value's case", () => {
    expect(nonceValue("'NONCE-AbC'")).toBe("AbC");
  });
});

describe("hasKeyword and isNoneList", () => {
  it("compare keywords case-insensitively", () => {
    expect(hasKeyword(["'STRICT-DYNAMIC'"], "'strict-dynamic'")).toBe(true);
    expect(isNoneList(["'NONE'"])).toBe(true);
    expect(isNoneList(["'none'", "https:"])).toBe(false);
  });
});

describe("unsafeInlineOverride (§ 6.7.3.2)", () => {
  it.each([
    [["'nonce-a'"], "script", "nonce-or-hash"],
    [["'sha256-a='"], "style", "nonce-or-hash"],
    [["'strict-dynamic'"], "script", "strict-dynamic"],
    [["'strict-dynamic'"], "style", null],
    [["'self'"], "script", null],
  ] as const)("%j for %s gives %s", (sourceList, type, override) => {
    expect(unsafeInlineOverride([...sourceList], type)).toBe(override);
  });
});
