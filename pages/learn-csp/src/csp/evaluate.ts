// Decide whether one resource or behavior on a page is allowed by a policy.
// Follows CSP Level 3 § 6.7 and § 6.8: https://w3c.github.io/webappsec-csp/

import { fallbackDirectiveNames } from "./directives";
import {
  hashValue,
  hasKeyword,
  isNoneList,
  nonceValue,
  OVERRIDE_TEXT,
  unsafeInlineOverride,
} from "./expression";
import { matchSourceList } from "./match";
import type { Delivery, Policy } from "./policy";
import { getDirective } from "./policy";

export type ResourceKind =
  | "script" // <script src>
  | "inline-script" // <script>…</script>
  | "script-attr" // onclick="…"
  | "eval" // eval(), new Function(), setTimeout("…")
  | "style" // <link rel=stylesheet>
  | "inline-style" // <style>…</style>
  | "style-attr" // style="…"
  | "img"
  | "font"
  | "connect" // fetch(), XHR, WebSocket, EventSource, sendBeacon
  | "frame"
  | "worker"
  | "form" // form submission
  | "base"; // <base href>

export interface Resource {
  id: string;
  kind: ResourceKind;
  /** What the resource looks like in the page source. */
  snippet: string;
  /** Short label for lists. */
  label: string;
  url?: string;
  nonce?: string;
  /** Inline content, for hashes. */
  content?: string;
  /** For eval: the string that is compiled. A report with 'report-sample' samples it (§ 4.4.1). */
  compiledSource?: string;
  /** Base64 SHA-256 of the UTF-8 content. */
  sha256?: string;
  /** True when the HTML parser created the element (markup, document.write). */
  parserInserted: boolean;
  /** Injected by an attacker. A good policy blocks it. */
  injected: boolean;
  /** Where the browser says the violation happened, for reports. */
  sourceFile?: string;
  line?: number;
  column?: number;
}

/** CSP § 6.8.1 / § 6.8.2: the directive each kind of check starts from. */
const EFFECTIVE_DIRECTIVE_BY_KIND: Record<ResourceKind, string> = {
  script: "script-src-elem",
  "inline-script": "script-src-elem",
  "script-attr": "script-src-attr",
  eval: "script-src",
  style: "style-src-elem",
  "inline-style": "style-src-elem",
  "style-attr": "style-src-attr",
  img: "img-src",
  font: "font-src",
  connect: "connect-src",
  frame: "frame-src",
  worker: "worker-src",
  form: "form-action",
  base: "base-uri",
};

export function effectiveDirectiveOf(kind: ResourceKind): string {
  return EFFECTIVE_DIRECTIVE_BY_KIND[kind];
}

/** How a directive in the fallback list took part in one check. */
export type FallbackState = "decides" | "not-set" | "not-consulted";

export interface FallbackStep {
  name: string;
  state: FallbackState;
}

export interface Verdict {
  /** True when the policy forbids it. With a report-only policy it still runs, and is reported. */
  violates: boolean;
  /** The directive the check starts from, as named in reports. */
  effectiveDirective: string;
  /** The fallback list (§ 6.8.3), most specific first, with the part each directive played. */
  fallbackList: FallbackStep[];
  /** The first directive of the fallback list that is set: its value decides. Null when none is set. */
  governing: string | null;
  /** The source expression that allowed it, if any. */
  matched?: string;
  reason: string;
}

export interface EvalContext {
  /** The page's URL; its origin is what 'self' means. */
  pageUrl: string;
  delivery: Delivery;
}

function isInline(kind: ResourceKind): boolean {
  return (
    kind === "inline-script" ||
    kind === "script-attr" ||
    kind === "inline-style" ||
    kind === "style-attr"
  );
}

function fallbackSteps(names: string[], governing: string | null): FallbackStep[] {
  const decidingIndex = governing === null ? -1 : names.indexOf(governing);
  return names.map((name, i) => ({
    name,
    state:
      i === decidingIndex
        ? "decides"
        : decidingIndex !== -1 && i > decidingIndex
          ? "not-consulted"
          : "not-set",
  }));
}

interface VerdictBuilder {
  allow: (matched: string, reason: string) => Verdict;
  violate: (reason: string) => Verdict;
}

/** The governing directive's source list, a label for explanations, and the verdict builder. */
interface DirectiveContext {
  sourceList: string[];
  directiveLabel: string;
  decide: VerdictBuilder;
}

export function evaluate(resource: Resource, policy: Policy, ctx: EvalContext): Verdict {
  const effective = effectiveDirectiveOf(resource.kind);
  const fallbackNames = fallbackDirectiveNames(effective);
  const governingDirective = fallbackNames
    .map((name) => getDirective(policy, name, ctx.delivery))
    .find((d) => d !== undefined);
  const governing = governingDirective?.name ?? null;
  const commonFields = {
    effectiveDirective: effective,
    fallbackList: fallbackSteps(fallbackNames, governing),
    governing,
  };

  if (!governingDirective) {
    const reason =
      fallbackNames.length === 1
        ? `${effective} is not set, and it has no fallback: default-src does not cover it.`
        : `None of ${fallbackNames.join(", ")} is set, so nothing restricts it.`;
    return { ...commonFields, violates: false, reason };
  }

  const directive: DirectiveContext = {
    sourceList: governingDirective.value,
    directiveLabel:
      governingDirective.name === effective
        ? effective
        : `${governingDirective.name} (fallback for ${effective})`,
    decide: {
      allow: (matched, reason) => ({ ...commonFields, violates: false, matched, reason }),
      violate: (reason) => ({ ...commonFields, violates: true, reason }),
    },
  };

  if (isInline(resource.kind)) return inlineVerdict(resource, directive);
  if (resource.kind === "eval") return evalVerdict(directive);
  return urlVerdict(resource, governingDirective.name, directive, ctx);
}

function evalVerdict({ sourceList, directiveLabel, decide }: DirectiveContext): Verdict {
  if (hasKeyword(sourceList, "'unsafe-eval'"))
    return decide.allow("'unsafe-eval'", `${directiveLabel} has 'unsafe-eval'.`);
  return decide.violate(
    `String-to-code compilation needs 'unsafe-eval' in ${directiveLabel}. Nonces and hashes do not help.`,
  );
}

/** Allows the resource when its nonce attribute matches a nonce source, else null. */
function nonceVerdict(
  resource: Resource,
  { sourceList, directiveLabel, decide }: DirectiveContext,
): Verdict | null {
  if (!resource.nonce) return null;
  const nonceSource = sourceList.find((e) => nonceValue(e) === resource.nonce);
  if (!nonceSource) return null;
  return decide.allow(
    nonceSource,
    `The nonce attribute matches ${nonceSource} in ${directiveLabel}.`,
  );
}

function urlVerdict(
  resource: Resource,
  governingName: string,
  directive: DirectiveContext,
  ctx: EvalContext,
): Verdict {
  const { sourceList, directiveLabel, decide } = directive;
  if (resource.url === undefined)
    throw new Error(`${resource.id} is a ${resource.kind} without a url`);
  const url = new URL(resource.url);
  const pageUrl = new URL(ctx.pageUrl);
  // A worker gets the script checks only through script-src. worker-src, child-src and
  // default-src use their own pre-request checks, which match URLs only (§ 6.2.2.1, § 6.1.1.1, § 6.1.3.1).
  const isScriptLike =
    resource.kind === "script" || (resource.kind === "worker" && governingName === "script-src");

  // Script (§ 6.7.1.1) and style (§ 6.1.14.1) requests are allowed by a matching nonce.
  const nonceMatch =
    isScriptLike || resource.kind === "style" ? nonceVerdict(resource, directive) : null;
  if (nonceMatch) return nonceMatch;
  if (isScriptLike && hasKeyword(sourceList, "'strict-dynamic'")) {
    if (resource.parserInserted)
      return decide.violate(
        `${directiveLabel} has 'strict-dynamic', so host, scheme and 'self' sources are ignored. ` +
          `This element came from the HTML parser and has no valid nonce.`,
      );
    return decide.allow(
      "'strict-dynamic'",
      `'strict-dynamic' in ${directiveLabel} trusts scripts that an already-trusted script creates (not parser-inserted).`,
    );
  }

  const matched = matchSourceList(url, sourceList, pageUrl);
  if (matched) return decide.allow(matched, `${url.href} matches ${matched} in ${directiveLabel}.`);
  return decide.violate(
    `${url.href} matches nothing in ${directiveLabel}: ${describeList(sourceList)}.`,
  );
}

function describeList(sourceList: string[]): string {
  if (sourceList.length === 0) return "the list is empty, which means 'none'";
  if (isNoneList(sourceList)) return "the list is 'none'";
  return sourceList.join(" ");
}

function inlineVerdict(resource: Resource, directive: DirectiveContext): Verdict {
  const { sourceList, directiveLabel, decide } = directive;
  const isScript = resource.kind === "inline-script" || resource.kind === "script-attr";
  const isElement = resource.kind === "inline-script" || resource.kind === "inline-style";
  const override = unsafeInlineOverride(sourceList, isScript ? "script" : "style");

  // § 6.7.3.2 Does a source list allow all inline behavior for type?
  if (hasKeyword(sourceList, "'unsafe-inline'") && override === null)
    return decide.allow(
      "'unsafe-inline'",
      `${directiveLabel} has 'unsafe-inline', which allows all inline code.`,
    );

  // § 6.7.3.3 Nonces apply only to <script> and <style> elements, not to attributes.
  const nonceMatch = isElement ? nonceVerdict(resource, directive) : null;
  if (nonceMatch) return nonceMatch;

  if (isElement || hasKeyword(sourceList, "'unsafe-hashes'")) {
    // § 6.7.3.3 lets 'strict-dynamic' match a script element that script created.
    if (
      resource.kind === "inline-script" &&
      hasKeyword(sourceList, "'strict-dynamic'") &&
      !resource.parserInserted
    )
      return decide.allow(
        "'strict-dynamic'",
        `'strict-dynamic' trusts scripts that an already-trusted script creates.`,
      );
    const hashSource = sourceList.find((e) => {
      const hash = hashValue(e);
      return hash?.algorithm === "sha256" && hash.value === resource.sha256;
    });
    if (hashSource)
      return decide.allow(
        hashSource,
        `The SHA-256 hash of the content matches ${hashSource} in ${directiveLabel}.`,
      );
  }

  const ignoredNote =
    hasKeyword(sourceList, "'unsafe-inline'") && override !== null
      ? ` 'unsafe-inline' is present but ignored, because the list has ${OVERRIDE_TEXT[override]}.`
      : "";
  if (!isElement)
    return decide.violate(
      `Inline ${isScript ? "event handlers" : "style attributes"} cannot carry a nonce. ` +
        `They need 'unsafe-inline', or 'unsafe-hashes' plus a matching hash, in ${directiveLabel}.${ignoredNote}`,
    );
  return decide.violate(
    `Inline ${isScript ? "script" : "style"} needs a matching nonce, a matching hash or 'unsafe-inline' in ${directiveLabel}.${ignoredNote}`,
  );
}
