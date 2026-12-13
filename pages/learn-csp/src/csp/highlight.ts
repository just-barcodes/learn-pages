import { isKnownDirective, takesSourceList } from "./directives";
import type { ExpressionKind } from "./expression";
import { classify } from "./expression";
import { ASCII_WHITESPACE_CLASS } from "./policy";

export type TokenType =
  | "directive"
  | "keyword"
  | "nonce-hash"
  | "scheme"
  | "host"
  | "wildcard"
  | "value" // a token of a directive whose value is not a source list
  | "invalid"
  | "plain"; // whitespace and semicolons

export interface HighlightToken {
  text: string;
  type: TokenType;
}

/** Split a policy into coloured tokens. Concatenating the texts gives back the input. */
export function highlightPolicy(serializedPolicy: string): HighlightToken[] {
  return serializedPolicy
    .split(";")
    .flatMap((part, i) => [
      ...(i > 0 ? [{ text: ";", type: "plain" as const }] : []),
      ...highlightDirective(part),
    ]);
}

/** Policies separate tokens by ASCII whitespace only (§ 2.2.1). */
const WHITESPACE_RUN_CAPTURED = new RegExp(`(${ASCII_WHITESPACE_CLASS}+)`);
const WHITESPACE_ONLY = new RegExp(`^${ASCII_WHITESPACE_CLASS}+$`);

function highlightDirective(part: string): HighlightToken[] {
  const pieces = part.split(WHITESPACE_RUN_CAPTURED).filter((piece) => piece !== "");
  const nameIndex = pieces.findIndex((piece) => !WHITESPACE_ONLY.test(piece));
  const directiveName = nameIndex === -1 ? "" : pieces[nameIndex].toLowerCase();
  const hasNonSourceListValue = isKnownDirective(directiveName) && !takesSourceList(directiveName);
  return pieces.map((piece, i): HighlightToken => {
    if (WHITESPACE_ONLY.test(piece)) return { text: piece, type: "plain" };
    if (i === nameIndex) return { text: piece, type: "directive" };
    if (hasNonSourceListValue)
      return { text: piece, type: piece.startsWith("'") ? "keyword" : "value" };
    return { text: piece, type: tokenTypeOf(piece) };
  });
}

const TYPE_OF_KIND: Record<ExpressionKind, TokenType> = {
  keyword: "keyword",
  nonce: "nonce-hash",
  hash: "nonce-hash",
  scheme: "scheme",
  host: "host",
  wildcard: "wildcard",
  invalid: "invalid",
};

function tokenTypeOf(expression: string): TokenType {
  return TYPE_OF_KIND[classify(expression)];
}

/** One directive per line, for display. Expects the "; " separator used in this page's examples. */
export function wrapPolicy(serializedPolicy: string, indent = ""): string {
  return serializedPolicy.replace(/; /g, `;\n${indent}`);
}
