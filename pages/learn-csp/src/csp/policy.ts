// Parsing a serialized policy, as in CSP Level 3 § 2.2.1 "Parse a serialized CSP".
// https://w3c.github.io/webappsec-csp/#parse-serialized-policy

import { DIRECTIVES_IGNORED_IN_META } from "./directives";

export interface Directive {
  /** Lowercased directive name. */
  name: string;
  /** Source expressions (or other tokens), split on ASCII whitespace. */
  value: string[];
}

export interface Policy {
  /** Ordered directive set. A repeated name keeps only the first occurrence. */
  directives: Directive[];
}

/** Where the policy came from: a response header or a <meta> element. */
export type Delivery = "header" | "meta";

/** Whether violations are blocked, or only reported (Content-Security-Policy-Report-Only). */
export type Disposition = "enforce" | "report";

/** The ASCII whitespace of § 2.2.1, as a regex character class. U+00A0 and other Unicode spaces are not in it. */
export const ASCII_WHITESPACE_CLASS = "[\\t\\n\\f\\r ]";
const ASCII_WHITESPACE_RUN = new RegExp(`${ASCII_WHITESPACE_CLASS}+`);
const ASCII_WHITESPACE_CHARS = new Set(["\t", "\n", "\f", "\r", " "]);

/** § 2.2.1 strips ASCII whitespace only. String.trim() would also strip U+00A0 and others. A linear scan, so a long whitespace run costs no backtracking. */
export function trimAsciiWhitespace(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && ASCII_WHITESPACE_CHARS.has(text[start])) start++;
  while (end > start && ASCII_WHITESPACE_CHARS.has(text[end - 1])) end--;
  return text.slice(start, end);
}

export interface DirectiveToken {
  text: string;
  name: string;
  value: string[];
  /** Why § 2.2.1 skips this token, or null when it is kept. */
  dropReason: "non-ascii" | "duplicate" | null;
}

/** § 2.2.1 drops a directive whose text is not an ASCII string. */
export function hasNonAscii(text: string): boolean {
  // oxlint-disable-next-line no-control-regex
  return /[^\x00-\x7f]/.test(text);
}

/** The steps of § 2.2.1: split on ";", trim, skip non-ASCII tokens and repeated names. */
export function tokenize(serializedPolicy: string): DirectiveToken[] {
  const seen = new Set<string>();
  const tokens: DirectiveToken[] = [];
  for (const raw of serializedPolicy.split(";")) {
    const text = trimAsciiWhitespace(raw);
    if (text === "") continue;
    const [first, ...value] = text.split(ASCII_WHITESPACE_RUN);
    const name = first.toLowerCase();
    if (hasNonAscii(text)) {
      tokens.push({ text, name, value, dropReason: "non-ascii" });
    } else if (seen.has(name)) {
      tokens.push({ text, name, value, dropReason: "duplicate" });
    } else {
      seen.add(name);
      tokens.push({ text, name, value, dropReason: null });
    }
  }
  return tokens;
}

/** Parse one serialized policy. Unknown directives are kept, so the caller can report them. */
export function parsePolicy(serializedPolicy: string): Policy {
  const directives = tokenize(serializedPolicy)
    .filter((t) => t.dropReason === null)
    .map(({ name, value }) => ({ name, value }));
  return { directives };
}

export function serializePolicy(policy: Policy): string {
  return policy.directives.map((d) => [d.name, ...d.value].join(" ")).join("; ");
}

/** The directive the browser would use, after dropping the ones the delivery ignores. */
export function getDirective(
  policy: Policy,
  name: string,
  delivery: Delivery = "header",
): Directive | undefined {
  if (delivery === "meta" && DIRECTIVES_IGNORED_IN_META.has(name)) return undefined;
  return policy.directives.find((d) => d.name === name);
}
