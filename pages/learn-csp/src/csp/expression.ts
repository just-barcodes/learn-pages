// Source expressions, as in CSP Level 3 § 2.3.1, and what the keywords mean.
// https://w3c.github.io/webappsec-csp/#framework-directive-source-list

export type ExpressionKind =
  "wildcard" | "keyword" | "nonce" | "hash" | "scheme" | "host" | "invalid";

export interface HostSource {
  scheme: string | null;
  host: string;
  port: string | null;
  path: string;
}

export const KEYWORDS = new Set([
  "'self'",
  "'none'",
  "'unsafe-inline'",
  "'unsafe-eval'",
  "'unsafe-hashes'",
  "'strict-dynamic'",
  "'report-sample'",
  "'wasm-unsafe-eval'",
  "'unsafe-allow-redirects'",
  "'trusted-types-eval'",
  "'report-sha256'",
  "'report-sha384'",
  "'report-sha512'",
  "'unsafe-webtransport-hashes'",
  // Not in CSP3: defined by the Speculation Rules draft for <script type="speculationrules">.
  "'inline-speculation-rules'",
]);

// The § 2.3.1 grammar is ABNF, whose quoted strings are case-insensitive: 'NONCE-…' is valid.
// The captured value keeps its case, because nonces are compared exactly.
const NONCE_SOURCE_PATTERN = /^'nonce-([A-Za-z0-9+/_-]+={0,2})'$/i;
const HASH_SOURCE_PATTERN = /^'(sha256|sha384|sha512)-([A-Za-z0-9+/_-]+={0,2})'$/i;
const SCHEME_SOURCE_PATTERN = /^([A-Za-z][A-Za-z0-9+.-]*):$/;
const HOST_SOURCE_PATTERN =
  /^(?:([A-Za-z][A-Za-z0-9+.-]*):\/\/)?(\*|(?:\*\.)?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.?)(?::(\d+|\*))?(\/[^;,]*)?$/;

export function classify(expression: string): ExpressionKind {
  const lower = expression.toLowerCase();
  if (expression === "*") return "wildcard";
  if (KEYWORDS.has(lower)) return "keyword";
  if (NONCE_SOURCE_PATTERN.test(expression)) return "nonce";
  if (HASH_SOURCE_PATTERN.test(expression)) return "hash";
  if (SCHEME_SOURCE_PATTERN.test(expression)) return "scheme";
  if (HOST_SOURCE_PATTERN.test(expression)) return "host";
  return "invalid";
}

export function parseHostSource(expression: string): HostSource | null {
  const m = HOST_SOURCE_PATTERN.exec(expression);
  if (!m) return null;
  return {
    scheme: m[1]?.toLowerCase() ?? null,
    host: m[2].toLowerCase(),
    port: m[3] ?? null,
    path: m[4] ?? "",
  };
}

export type InlineType = "script" | "style";
export type UnsafeInlineOverride = "nonce-or-hash" | "strict-dynamic";

/** How the page names each override in explanations. */
export const OVERRIDE_TEXT: Record<UnsafeInlineOverride, string> = {
  "nonce-or-hash": "a nonce or hash",
  "strict-dynamic": "'strict-dynamic'",
};

/**
 * § 6.7.3.2: what switches 'unsafe-inline' off in this list for this inline type, or null.
 * 'strict-dynamic' does so only for scripts (script elements and script attributes).
 */
export function unsafeInlineOverride(
  sourceList: string[],
  type: InlineType,
): UnsafeInlineOverride | null {
  if (sourceList.some((e) => classify(e) === "nonce" || classify(e) === "hash"))
    return "nonce-or-hash";
  if (type === "script" && hasKeyword(sourceList, "'strict-dynamic'")) return "strict-dynamic";
  return null;
}

export function nonceValue(expression: string): string | null {
  return NONCE_SOURCE_PATTERN.exec(expression)?.[1] ?? null;
}

/** Algorithm and base64 value, with base64url normalized to base64 (§ 6.7.3.3). */
export function hashValue(expression: string): { algorithm: string; value: string } | null {
  const m = HASH_SOURCE_PATTERN.exec(expression);
  if (!m) return null;
  return { algorithm: m[1].toLowerCase(), value: m[2].replace(/-/g, "+").replace(/_/g, "/") };
}

/** An empty source list, or exactly 'none', matches nothing. */
export function isNoneList(sourceList: string[]): boolean {
  return sourceList.length === 0 || (sourceList.length === 1 && hasKeyword(sourceList, "'none'"));
}

/** Is this expression the keyword? Keywords are case-insensitive. */
export function equalsKeyword(expression: string, keyword: string): boolean {
  return expression.toLowerCase() === keyword;
}

/** Does the list contain this keyword? */
export function hasKeyword(sourceList: string[], keyword: string): boolean {
  return sourceList.some((e) => equalsKeyword(e, keyword));
}
