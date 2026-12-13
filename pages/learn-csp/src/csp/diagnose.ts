// Problems a reader is likely to hit in a policy, found while parsing it as § 2.2.1 does.

import {
  DIRECTIVES_IGNORED_IN_META,
  governedInlineTypes,
  governingDirectiveName,
  isKnownDirective,
  takesSourceList,
} from "./directives";
import type { UnsafeInlineOverride } from "./expression";
import {
  classify,
  hasKeyword,
  equalsKeyword,
  KEYWORDS,
  OVERRIDE_TEXT,
  unsafeInlineOverride,
} from "./expression";
import type { Delivery, DirectiveToken } from "./policy";
import { tokenize } from "./policy";

export interface Diagnostic {
  level: "warning" | "note";
  directive?: string;
  message: string;
}

/** Keywords as people mistype them: without the single quotes. */
const UNQUOTED_KEYWORDS = new Set([...KEYWORDS].map((k) => k.slice(1, -1)));

const NONCE_HASH_PREVIEW_LENGTH = 18;

/** Problems a reader is likely to hit, in the order they appear in the policy. */
export function diagnose(serializedPolicy: string, delivery: Delivery): Diagnostic[] {
  const tokens = tokenize(serializedPolicy);
  const setNames = new Set(
    tokens
      .filter((t) => t.dropReason === null)
      .filter((t) => delivery === "header" || !DIRECTIVES_IGNORED_IN_META.has(t.name))
      .map((t) => t.name),
  );
  const directiveDiagnostics = tokens.flatMap((t) => diagnoseDirective(t, delivery, setNames));
  return delivery === "header" && serializedPolicy.includes(",")
    ? [COMMA_IN_HEADER, ...directiveDiagnostics]
    : directiveDiagnostics;
}

/** § 2.2: a header value is a comma-separated list of policies. */
const COMMA_IN_HEADER: Diagnostic = {
  level: "warning",
  message:
    "A comma in a header value starts a second policy, and a resource must pass both. This playground checks one policy at a time: test each one on its own.",
};

function diagnoseDirective(
  token: DirectiveToken,
  delivery: Delivery,
  setNames: ReadonlySet<string>,
): Diagnostic[] {
  const { name } = token;
  if (token.dropReason === "non-ascii") {
    const hasCurlyQuotes = /[‘’“”]/.test(token.text);
    return [
      {
        level: "warning",
        message: hasCurlyQuotes
          ? `"${token.text}" contains curly quotes (‘ ’). The whole directive is dropped: CSP needs straight ASCII quotes (').`
          : `"${token.text}" contains non-ASCII characters, so the whole directive is dropped.`,
      },
    ];
  }
  const warn = (message: string): Diagnostic => ({ level: "warning", directive: name, message });
  const note = (message: string): Diagnostic => ({ level: "note", directive: name, message });
  if (token.dropReason === "duplicate")
    return [warn(`${name} appears twice. Only the first one counts; this one is ignored.`)];
  if (!isKnownDirective(name))
    return [warn(`${name} is not a CSP directive. The browser ignores it.`)];
  if (delivery === "meta" && DIRECTIVES_IGNORED_IN_META.has(name))
    return [warn(`${name} is ignored in a <meta> policy. Send it as an HTTP header.`)];
  if (!takesSourceList(name)) return [];

  const sourceList = token.value;
  const diagnostics: Diagnostic[] = sourceList.flatMap((expression) => {
    const lower = expression.toLowerCase();
    const quotedKind = classify(`'${expression}'`);
    if (UNQUOTED_KEYWORDS.has(lower))
      return [warn(`${lower} without quotes is a host name, not a keyword. Write '${lower}'.`)];
    if (quotedKind === "nonce" || quotedKind === "hash")
      return [
        warn(
          `${expression.slice(0, NONCE_HASH_PREVIEW_LENGTH)}… needs single quotes to be a nonce or hash.`,
        ),
      ];
    return [];
  });
  if (sourceList.length === 0)
    diagnostics.push(note(`${name} has no value, which means the same as 'none'.`));
  if (sourceList.length > 1 && hasKeyword(sourceList, "'none'"))
    diagnostics.push(note(`'none' has no effect next to other sources in ${name}.`));
  diagnostics.push(...unsafeInlineNotes(name, sourceList, setNames).map(note));
  if (
    hasKeyword(sourceList, "'strict-dynamic'") &&
    governingDirectiveName("script-src-elem", setNames) === name &&
    sourceList.some(isAllowlistSource)
  )
    diagnostics.push(note(strictDynamicNote(name, setNames)));
  return diagnostics;
}

/** The -elem and -attr directives, added in CSP 3. Browsers without CSP 3 ignore them entirely. */
const CSP3_ONLY_DIRECTIVES: ReadonlySet<string> = new Set([
  "script-src-elem",
  "script-src-attr",
  "style-src-elem",
  "style-src-attr",
]);

/** Which browsers still use 'unsafe-inline' when the override switches it off. */
const OLD_BROWSER_NOTE: Record<UnsafeInlineOverride, string> = {
  "nonce-or-hash": `Browsers without CSP 2 still use it, and it allows all inline code there.`,
  "strict-dynamic": `Browsers without CSP 3 ignore 'strict-dynamic' and still use it.`,
};

/**
 * The fetch directives that default-src can decide where 'strict-dynamic' does not apply: only the
 * script-src family runs the script checks (§ 6.7.1.1). default-src runs the effective directive's
 * own check with its value (§ 6.1.3.1), and worker-src matches URLs only (§ 6.2.2.1). Workers that
 * script-src decides get the script checks.
 */
const OTHER_DEFAULT_SRC_USES: [directive: string, label: string][] = [
  ["img-src", "images"],
  ["font-src", "fonts"],
  ["media-src", "media"],
  ["style-src-elem", "styles"],
  ["connect-src", "connections"],
  ["frame-src", "frames"],
  ["object-src", "plugins"],
  ["manifest-src", "manifests"],
  ["worker-src", "workers"],
];

function strictDynamicNote(name: string, setNames: ReadonlySet<string>): string {
  const start = `'strict-dynamic' makes ${name} ignore 'self', host and scheme sources for scripts. `;
  // Browsers without CSP 3 ignore script-src-elem itself, so no browser uses these sources.
  if (CSP3_ONLY_DIRECTIVES.has(name))
    return `${start}No browser uses them: browsers without CSP 3 ignore ${name} itself.`;
  // Under script-src, workers get the script checks, so 'strict-dynamic' applies to them too.
  const others = OTHER_DEFAULT_SRC_USES.filter(
    ([directive]) =>
      governingDirectiveName(directive, setNames) === name &&
      !(directive === "worker-src" && name === "script-src"),
  ).map(([, label]) => label);
  if (others.length === 0) return `${start}They only matter to browsers without CSP 3.`;
  const list =
    others.length === 1 ? others[0] : `${others.slice(0, -1).join(", ")} and ${others.at(-1)}`;
  return `${start}For scripts they only matter to browsers without CSP 3; they still apply to ${list}.`;
}

/** Uses the same rule (§ 6.7.3.2) as the evaluator, per inline type the directive decides. */
function unsafeInlineNotes(
  name: string,
  sourceList: string[],
  setNames: ReadonlySet<string>,
): string[] {
  if (!hasKeyword(sourceList, "'unsafe-inline'")) return [];
  const types = governedInlineTypes(name, setNames);
  const ignored = types.flatMap((type) => {
    const override = unsafeInlineOverride(sourceList, type);
    return override === null ? [] : [{ type, override }];
  });
  if (ignored.length === 0) return [];
  const { override } = ignored[0];
  const reason = OVERRIDE_TEXT[override];
  // Browsers that predate a CSP 3 directive never read its 'unsafe-inline'.
  const oldBrowsers = CSP3_ONLY_DIRECTIVES.has(name)
    ? `Browsers without CSP 3 ignore ${name} itself.`
    : OLD_BROWSER_NOTE[override];
  if (ignored.length === types.length)
    return [`'unsafe-inline' is ignored in ${name} because the list has ${reason}. ${oldBrowsers}`];
  return [
    `'unsafe-inline' is ignored for scripts in ${name} because the list has ${reason}, ` +
      `but it still allows inline styles.`,
  ];
}

/** Sources that 'strict-dynamic' switches off for scripts: 'self', hosts, schemes and *. */
function isAllowlistSource(expression: string): boolean {
  const kind = classify(expression);
  return (
    kind === "host" ||
    kind === "scheme" ||
    kind === "wildcard" ||
    equalsKeyword(expression, "'self'")
  );
}
