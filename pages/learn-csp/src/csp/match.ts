// URL matching, as in CSP Level 3 § 6.7.2.7 to § 6.7.2.12.
// https://w3c.github.io/webappsec-csp/#match-url-to-source-list

import type { HostSource } from "./expression";
import { classify, equalsKeyword, isNoneList, parseHostSource } from "./expression";
import { hasNonAscii } from "./policy";

/** § 6.7.2.9: may an expression's scheme match a URL's scheme? Allows secure upgrades. */
export function schemePartMatches(expressionScheme: string, urlScheme: string): boolean {
  const expected = expressionScheme.toLowerCase();
  const actual = urlScheme.toLowerCase();
  if (expected === actual) return true;
  if (expected === "http" && actual === "https") return true;
  if (expected === "ws" && (actual === "wss" || actual === "http" || actual === "https"))
    return true;
  if (expected === "wss" && actual === "https") return true;
  return false;
}

/** The parsed URL, or null. Not URL.canParse, which needs Safari 17. */
export function parseUrl(value: string, base?: string): URL | null {
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
}

/** True for a dotted-quad IPv4 host or a bracketed IPv6 host. */
function isIpHost(host: string): boolean {
  return /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith("[");
}

/**
 * § 6.7.2.10. The algorithm starts with "If host is not a domain, return Does Not Match",
 * so IP address hosts never match, not even an exact IP expression.
 */
export function hostPartMatches(expressionHost: string, urlHost: string): boolean {
  const host = urlHost.toLowerCase();
  if (isIpHost(host)) return false;
  if (expressionHost === "*") return true;
  if (expressionHost.startsWith("*.")) return host.endsWith(expressionHost.slice(1).toLowerCase());
  return expressionHost.toLowerCase() === host;
}

const DEFAULT_PORTS: Record<string, number> = { http: 80, https: 443, ws: 80, wss: 443, ftp: 21 };

function schemeOf(url: URL): string {
  return url.protocol.slice(0, -1);
}

function portOf(url: URL): number | null {
  return url.port === "" ? null : Number(url.port);
}

/** § 6.7.2.11 */
export function portPartMatches(expressionPort: string | null, url: URL): boolean {
  if (expressionPort === "*") return true;
  const expectedPort = expressionPort === null ? null : Number(expressionPort);
  const actualPort = portOf(url);
  if (expectedPort === actualPort) return true;
  if (actualPort === null && expectedPort === DEFAULT_PORTS[schemeOf(url)]) return true;
  return false;
}

/** § 6.7.2.12 */
export function pathPartMatches(expressionPath: string, urlPath: string): boolean {
  if (expressionPath === "") return true;
  if (expressionPath === "/" && urlPath === "") return true;
  const isExact = !expressionPath.endsWith("/");
  const expressionPieces = expressionPath.split("/");
  const urlPieces = urlPath.split("/");
  if (expressionPieces.length > urlPieces.length) return false;
  if (isExact && expressionPieces.length !== urlPieces.length) return false;
  const compared = isExact ? expressionPieces : expressionPieces.slice(0, -1);
  return compared.every((piece, i) => safeDecode(piece) === safeDecode(urlPieces[i]));
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export interface MatchResult {
  matches: boolean;
  /** One line per check, in the order the algorithm makes them. */
  steps: string[];
}

const matchResult = (matches: boolean, steps: string[]): MatchResult => ({ matches, steps });

/**
 * § 6.7.2.8 compares with the page's origin, not its URL. They differ for a blob: page URL,
 * whose origin is that of the URL inside it. An opaque origin stays as the URL.
 */
function originUrl(pageUrl: URL): URL {
  return pageUrl.origin === "null" ? pageUrl : new URL(pageUrl.origin);
}

/** § 6.7.2.8, with a trace of each check for the explainer. */
export function matchExpression(
  url: URL,
  expression: string,
  pageUrl: URL,
  redirectCount = 0,
): MatchResult {
  const pageOrigin = originUrl(pageUrl);
  const scheme = schemeOf(url);
  const kind = classify(expression);
  if (kind === "wildcard") return matchWildcard(scheme, schemeOf(pageOrigin));
  if (kind === "scheme") return matchScheme(expression.slice(0, -1), scheme);
  if (kind === "host")
    return matchHost(url, parseHostSource(expression), pageOrigin, redirectCount);
  if (kind === "keyword" && equalsKeyword(expression, "'self'")) return matchSelf(url, pageOrigin);
  if (kind === "keyword")
    return matchResult(false, [`${expression} is a keyword; it never matches a URL.`]);
  if (kind === "nonce" || kind === "hash")
    return matchResult(false, [`${kind === "nonce" ? "Nonces" : "Hashes"} never match a URL.`]);
  const dropNote = hasNonAscii(expression)
    ? " It contains a non-ASCII character: in a policy, the whole directive is dropped (§ 2.2.1)."
    : "";
  return matchResult(false, [
    `${expression} is not a valid source expression; it is ignored.${dropNote}`,
  ]);
}

function matchWildcard(scheme: string, pageScheme: string): MatchResult {
  if (scheme === "http" || scheme === "https")
    return matchResult(true, [`* matches any http: or https: URL.`]);
  if (scheme === pageScheme)
    return matchResult(true, [`* matches the page's own scheme (${scheme}:).`]);
  return matchResult(false, [`* does not match ${scheme}: URLs. List ${scheme}: explicitly.`]);
}

function matchScheme(expressionScheme: string, scheme: string): MatchResult {
  if (!schemePartMatches(expressionScheme, scheme))
    return matchResult(false, [`Scheme ${expressionScheme}: does not cover ${scheme}:.`]);
  return matchResult(true, [
    expressionScheme.toLowerCase() === scheme
      ? `Scheme ${scheme}: matches.`
      : `Scheme ${expressionScheme}: also allows the secure upgrade to ${scheme}:.`,
  ]);
}

/** Why a host that looks right does not match, or "" when the mismatch is plain. */
function hostMismatchHint(expressionHost: string, urlHost: string): string {
  if (expressionHost.startsWith("*.") && urlHost === expressionHost.slice(2))
    return ` A *. wildcard does not match the bare domain.`;
  if (!isIpHost(urlHost)) return "";
  const ipNote = ` ${urlHost} is an IP address, and § 6.7.2.10 matches domains only.`;
  if (expressionHost.toLowerCase() === urlHost.toLowerCase())
    return `${ipNote} A note in § 2.3.1 says 127.0.0.1 does match, so browsers may differ.`;
  if (expressionHost === "*" || expressionHost.startsWith("*.")) return ipNote;
  return "";
}

function matchHost(
  url: URL,
  source: HostSource | null,
  pageOrigin: URL,
  redirectCount: number,
): MatchResult {
  const steps: string[] = [];
  const done = (matches: boolean, step: string) => matchResult(matches, [...steps, step]);
  if (source === null) return done(false, `Not a valid host source.`);
  const scheme = schemeOf(url);
  if (source.scheme !== null) {
    if (!schemePartMatches(source.scheme, scheme))
      return done(false, `Scheme ${source.scheme}: does not cover ${scheme}:.`);
    steps.push(`Scheme ${source.scheme}: covers ${scheme}:.`);
  }
  if (url.hostname === "") return done(false, `${scheme}: URLs have no host.`);
  if (source.scheme === null) {
    const pageScheme = schemeOf(pageOrigin);
    if (!schemePartMatches(pageScheme, scheme))
      return done(
        false,
        `No scheme given, so the page's scheme (${pageScheme}:) is used, and it does not cover ${scheme}:.`,
      );
    steps.push(`No scheme given: the page's scheme (${pageScheme}:) covers ${scheme}:.`);
  }
  if (!hostPartMatches(source.host, url.hostname)) {
    const hint = hostMismatchHint(source.host, url.hostname);
    return done(false, `Host ${source.host} does not match ${url.hostname}.${hint}`);
  }
  steps.push(`Host ${source.host} matches ${url.hostname}.`);
  if (!portPartMatches(source.port, url)) {
    const expectedPortText =
      source.port === null ? `the default port of ${scheme}: (none given)` : `port ${source.port}`;
    return done(
      false,
      `Port: the URL uses ${url.port || "the default port"}, not ${expectedPortText}.`,
    );
  }
  steps.push(
    source.port === null ? `No port given, and the URL uses the default port.` : `Port matches.`,
  );
  if (source.path !== "") {
    if (redirectCount > 0) {
      steps.push(`Path ignored: the request was redirected (CSP3 § 7.6).`);
    } else if (!pathPartMatches(source.path, url.pathname)) {
      return done(
        false,
        source.path.endsWith("/")
          ? `Path ${url.pathname} is not under ${source.path}.`
          : `Path ${source.path} must equal ${url.pathname} exactly (it does not end in /).`,
      );
    } else {
      steps.push(`Path ${source.path} matches ${url.pathname}.`);
    }
  }
  return done(true, `Match.`);
}

function matchSelf(url: URL, pageOrigin: URL): MatchResult {
  const scheme = schemeOf(url);
  if (scheme === "blob") return matchResult(false, [`'self' never matches blob: URLs.`]);
  // Opaque origins (data:, file:, about:) all serialize as "null" but are never the same origin.
  if (url.origin !== "null" && url.origin === pageOrigin.origin)
    return matchResult(true, [`'self' matches the page's own origin.`]);
  if (pageOrigin.origin === "null")
    return matchResult(false, [
      `The page has an opaque origin (file:, data:, about:), so 'self' matches no URL.`,
    ]);
  // The same port, or both the default port of their scheme (WHATWG URL drops default ports).
  const isSamePort = portOf(url) === portOf(pageOrigin);
  const isUpgrade =
    scheme === "https" ||
    scheme === "wss" ||
    (schemeOf(pageOrigin) === "http" && (scheme === "http" || scheme === "ws"));
  if (url.hostname === pageOrigin.hostname && isSamePort && isUpgrade)
    return matchResult(true, [
      `'self' allows the same host over ${scheme}: (a secure or same-level upgrade).`,
    ]);
  if (url.hostname !== pageOrigin.hostname && url.hostname.endsWith(`.${pageOrigin.hostname}`))
    return matchResult(false, [
      `'self' is one origin. It does not cover the subdomain ${url.hostname}.`,
    ]);
  if (url.origin === "null")
    return matchResult(false, [
      `${scheme}: URLs have an opaque origin, which is never the page's origin.`,
    ]);
  return matchResult(false, [
    `'self' is ${pageOrigin.origin}; ${url.origin} is a different origin.`,
  ]);
}

/** § 6.7.2.7. Returns the expression that matched, or null. */
export function matchSourceList(
  url: URL,
  sourceList: string[],
  pageUrl: URL,
  redirectCount = 0,
): string | null {
  if (isNoneList(sourceList)) return null;
  return sourceList.find((e) => matchExpression(url, e, pageUrl, redirectCount).matches) ?? null;
}
