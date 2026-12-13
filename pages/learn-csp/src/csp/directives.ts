// The directives the browser knows, and how fetch directives fall back (CSP Level 3 § 6.8.3).
// https://w3c.github.io/webappsec-csp/#directive-fallback-list

import type { InlineType } from "./expression";

/** Every directive the browser knows, and whether its value is a source list. */
const DIRECTIVES: Record<string, { takesSourceList: boolean }> = {
  "default-src": { takesSourceList: true },
  "child-src": { takesSourceList: true },
  "connect-src": { takesSourceList: true },
  "fenced-frame-src": { takesSourceList: true },
  "font-src": { takesSourceList: true },
  "frame-src": { takesSourceList: true },
  "img-src": { takesSourceList: true },
  "manifest-src": { takesSourceList: true },
  "media-src": { takesSourceList: true },
  "object-src": { takesSourceList: true },
  "script-src": { takesSourceList: true },
  "script-src-elem": { takesSourceList: true },
  "script-src-attr": { takesSourceList: true },
  "style-src": { takesSourceList: true },
  "style-src-elem": { takesSourceList: true },
  "style-src-attr": { takesSourceList: true },
  "worker-src": { takesSourceList: true },
  "base-uri": { takesSourceList: true },
  "form-action": { takesSourceList: true },
  "frame-ancestors": { takesSourceList: true },
  webrtc: { takesSourceList: false },
  sandbox: { takesSourceList: false },
  "report-uri": { takesSourceList: false },
  "report-to": { takesSourceList: false },
  "upgrade-insecure-requests": { takesSourceList: false },
  "block-all-mixed-content": { takesSourceList: false },
  "require-trusted-types-for": { takesSourceList: false },
  "trusted-types": { takesSourceList: false },
};

export function isKnownDirective(name: string): boolean {
  return Object.hasOwn(DIRECTIVES, name);
}

export function takesSourceList(name: string): boolean {
  return isKnownDirective(name) && DIRECTIVES[name].takesSourceList;
}

/** Ignored when the policy comes from a <meta> element (§ 3.3). */
export const DIRECTIVES_IGNORED_IN_META = new Set(["frame-ancestors", "report-uri", "sandbox"]);

/** CSP § 6.8.3. Directives outside this list never fall back. Eval uses script-src, then default-src (§ 4.4). */
export function fallbackDirectiveNames(directive: string): string[] {
  switch (directive) {
    case "script-src-elem":
      return ["script-src-elem", "script-src", "default-src"];
    case "script-src-attr":
      return ["script-src-attr", "script-src", "default-src"];
    case "style-src-elem":
      return ["style-src-elem", "style-src", "default-src"];
    case "style-src-attr":
      return ["style-src-attr", "style-src", "default-src"];
    case "worker-src":
      return ["worker-src", "child-src", "script-src", "default-src"];
    case "frame-src":
      return ["frame-src", "child-src", "default-src"];
    case "script-src":
    case "style-src":
    case "connect-src":
    case "manifest-src":
    case "object-src":
    case "media-src":
    case "font-src":
    case "img-src":
      return [directive, "default-src"];
    default:
      return [directive];
  }
}

/** The first directive in the fallback list of `directive` that the policy sets (§ 6.8.3). */
export function governingDirectiveName(
  directive: string,
  setNames: ReadonlySet<string>,
): string | undefined {
  return fallbackDirectiveNames(directive).find((name) => setNames.has(name));
}

/** The effective directives of the inline checks of each type (§ 6.8.2). */
const INLINE_DIRECTIVES: Record<InlineType, string[]> = {
  script: ["script-src-elem", "script-src-attr"],
  style: ["style-src-elem", "style-src-attr"],
};

/** Which inline checks end up at directive `name`, given the directives the policy sets. */
export function governedInlineTypes(name: string, setNames: ReadonlySet<string>): InlineType[] {
  return (["script", "style"] as const).filter((type) =>
    INLINE_DIRECTIVES[type].some((d) => governingDirectiveName(d, setNames) === name),
  );
}
