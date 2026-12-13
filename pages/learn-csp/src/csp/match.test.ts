import { describe, expect, it } from "vitest";
import {
  hostPartMatches,
  matchExpression,
  matchSourceList,
  pathPartMatches,
  schemePartMatches,
} from "./match";

const page = new URL("https://shop.example/checkout");
const matches = (url: string, expression: string, pageUrl = page, redirectCount = 0) =>
  matchExpression(new URL(url), expression, pageUrl, redirectCount).matches;

describe("§ 6.7.2.9 scheme-part matching", () => {
  it("allows secure upgrades only", () => {
    expect(schemePartMatches("http", "https")).toBe(true);
    expect(schemePartMatches("https", "http")).toBe(false);
    expect(schemePartMatches("ws", "wss")).toBe(true);
    expect(schemePartMatches("ws", "https")).toBe(true);
    expect(schemePartMatches("ws", "http")).toBe(true);
    expect(schemePartMatches("wss", "https")).toBe(true);
    expect(schemePartMatches("wss", "ws")).toBe(false);
  });
});

describe("§ 6.7.2.10 host-part matching", () => {
  it("matches subdomains with *. but not the bare domain", () => {
    expect(hostPartMatches("*.example.com", "a.b.example.com")).toBe(true);
    expect(hostPartMatches("*.example.com", "example.com")).toBe(false);
    expect(hostPartMatches("EXAMPLE.com", "example.com")).toBe(true);
  });

  it("never matches an IP address host, even exactly (the algorithm's first step)", () => {
    expect(hostPartMatches("*", "10.0.0.1")).toBe(false);
    expect(hostPartMatches("*", "[::1]")).toBe(false);
    expect(hostPartMatches("127.0.0.1", "127.0.0.1")).toBe(false);
    expect(matches("http://127.0.0.1:3000/x.js", "http://127.0.0.1:3000")).toBe(false);
  });
});

describe("§ 6.7.2.12 path-part matching", () => {
  it("treats a trailing slash as a prefix and anything else as exact", () => {
    expect(pathPartMatches("/js/", "/js/app.js")).toBe(true);
    expect(pathPartMatches("/js/", "/jsx/app.js")).toBe(false);
    expect(pathPartMatches("/js/app.js", "/js/app.js")).toBe(true);
    expect(pathPartMatches("/js/app.js", "/js/app.js/x")).toBe(false);
    expect(pathPartMatches("/js", "/js/app.js")).toBe(false);
    expect(pathPartMatches("/a%20b/", "/a b/c")).toBe(true);
    // Malformed percent-encoding is compared as written.
    expect(pathPartMatches("/%E0%A4%A/", "/%E0%A4%A/x")).toBe(true);
    expect(pathPartMatches("/%E0%A4%A/", "/other/x")).toBe(false);
    expect(pathPartMatches("/", "")).toBe(true);
  });

  it("ignores the query string", () => {
    expect(matches("https://cdn.example/js/app.js?v=2", "https://cdn.example/js/app.js")).toBe(
      true,
    );
  });
});

describe("§ 6.7.2.8 matching a URL against one expression", () => {
  it("* matches http(s) and the page's scheme, not data: or blob:", () => {
    expect(matches("https://anything.example/x", "*")).toBe(true);
    expect(matches("http://anything.example/x", "*")).toBe(true);
    expect(matches("data:image/png;base64,AAAA", "*")).toBe(false);
    expect(matches("blob:https://shop.example/1", "*")).toBe(false);
    expect(matches("wss://shop.example/live", "*")).toBe(false);
  });

  it("scheme sources match the scheme and its secure upgrade", () => {
    expect(matches("data:image/png;base64,AAAA", "data:")).toBe(true);
    expect(matches("https://a.example/", "http:")).toBe(true);
    expect(matches("http://a.example/", "https:")).toBe(false);
  });

  it("schemeless hosts take the page's scheme, with upgrade", () => {
    expect(matches("https://cdn.example/x.js", "cdn.example")).toBe(true);
    expect(matches("http://cdn.example/x.js", "cdn.example")).toBe(false);
    const httpPage = new URL("http://shop.example/");
    expect(matches("https://cdn.example/x.js", "cdn.example", httpPage)).toBe(true);
  });

  it("uses the default port unless one is given", () => {
    expect(matches("https://cdn.example:8443/x.js", "https://cdn.example")).toBe(false);
    expect(matches("https://cdn.example:8443/x.js", "https://cdn.example:8443")).toBe(true);
    expect(matches("https://cdn.example:8443/x.js", "https://cdn.example:*")).toBe(true);
    expect(matches("https://cdn.example/x.js", "https://cdn.example:443")).toBe(true);
    expect(matches("wss://shop.example/live", "wss://shop.example:443")).toBe(true);
    expect(matches("ws://shop.example/live", "ws://shop.example:80")).toBe(true);
  });

  it("ignores paths after a redirect", () => {
    expect(matches("https://cdn.example/other.js", "https://cdn.example/lib.js")).toBe(false);
    expect(matches("https://cdn.example/other.js", "https://cdn.example/lib.js", page, 1)).toBe(
      true,
    );
  });

  it("'self' is the page's origin plus secure upgrades on the same host", () => {
    expect(matches("https://shop.example/a.js", "'self'")).toBe(true);
    expect(matches("wss://shop.example/live", "'self'")).toBe(true);
    expect(matches("ws://shop.example/live", "'self'")).toBe(false);
    expect(matches("https://cdn.shop.example/a.js", "'self'")).toBe(false);
    expect(matches("https://shop.example:8443/a.js", "'self'")).toBe(false);
    expect(matches("blob:https://shop.example/1", "'self'")).toBe(false);
    const httpPage = new URL("http://shop.example/");
    expect(matches("https://shop.example/a.js", "'self'", httpPage)).toBe(true);
    expect(matches("ws://shop.example/live", "'self'", httpPage)).toBe(true);
  });

  it("'self' on a non-default port allows upgrades on that port only", () => {
    const portPage = new URL("https://shop.example:8443/");
    expect(matches("wss://shop.example:8443/live", "'self'", portPage)).toBe(true);
    expect(matches("wss://shop.example/live", "'self'", portPage)).toBe(false);
  });

  it("an unquoted keyword is a host name", () => {
    expect(matches("https://shop.example/a.js", "self")).toBe(false);
    expect(matches("https://self/a.js", "self")).toBe(true);
  });

  it.each([
    ["data:,x", "cdn.example", false, "data: URLs have no host."],
    [
      "http://cdn.example/x.js",
      "https://cdn.example",
      false,
      "Scheme https: does not cover http:.",
    ],
    [
      "https://cdn.example/x.js",
      "'unsafe-inline'",
      false,
      "'unsafe-inline' is a keyword; it never matches a URL.",
    ],
    ["https://cdn.example/x.js", "'nonce-abc'", false, "Nonces never match a URL."],
    ["https://cdn.example/x.js", "'sha256-abc='", false, "Hashes never match a URL."],
    [
      "https://cdn.example/x.js",
      "'bogus'",
      false,
      "'bogus' is not a valid source expression; it is ignored.",
    ],
    [
      "https://shop.example/x.js",
      "'self'\u00a0",
      false,
      "'self'\u00a0 is not a valid source expression; it is ignored. It contains a non-ASCII character: in a policy, the whole directive is dropped (§ 2.2.1).",
    ],
    [
      "https://127.0.0.1/x.js",
      "127.0.0.1",
      false,
      "Host 127.0.0.1 does not match 127.0.0.1. 127.0.0.1 is an IP address, and § 6.7.2.10 matches domains only. A note in § 2.3.1 says 127.0.0.1 does match, so browsers may differ.",
    ],
    ["https://10.0.0.5/x.js", "cdn.example", false, "Host cdn.example does not match 10.0.0.5."],
    [
      "https://10.0.0.5/x.js",
      "https://*",
      false,
      "Host * does not match 10.0.0.5. 10.0.0.5 is an IP address, and § 6.7.2.10 matches domains only.",
    ],
    [
      "https://[::1]/x.js",
      "https://*.example",
      false,
      "Host *.example does not match [::1]. [::1] is an IP address, and § 6.7.2.10 matches domains only.",
    ],
    [
      "data:text/plain,x",
      "'self'",
      false,
      "data: URLs have an opaque origin, which is never the page's origin.",
    ],
    [
      "http://shop.example/a.js",
      "'self'",
      false,
      "'self' is https://shop.example; http://shop.example is a different origin.",
    ],
    [
      "https://cdn.shop.example/a.js",
      "'self'",
      false,
      "'self' is one origin. It does not cover the subdomain cdn.shop.example.",
    ],
    [
      "https://cdn.example/js/x.js",
      "https://cdn.example/js",
      false,
      "Path /js must equal /js/x.js exactly (it does not end in /).",
    ],
    ["https://cdn.example/x.js", "https://cdn.example", true, "Match."],
  ])("%s against %s: last step", (url, expression, expected, lastStep) => {
    const r = matchExpression(new URL(url), expression, page);
    expect(r.matches).toBe(expected);
    expect(r.steps.at(-1)).toBe(lastStep);
  });

  it("* matches the page's own non-http scheme", () => {
    const extensionPage = new URL("chrome-extension://abc/popup.html");
    expect(matches("chrome-extension://abc/x.js", "*", extensionPage)).toBe(true);
  });

  it("explains each check", () => {
    const r = matchExpression(new URL("https://example.com/x"), "*.example.com", page);
    expect(r.matches).toBe(false);
    expect(r.steps.at(-1)).toBe(
      "Host *.example.com does not match example.com. A *. wildcard does not match the bare domain.",
    );
  });
});

describe("§ 6.7.2.7 matching a source list", () => {
  const url = new URL("https://a.example/x.js");
  it("an empty list and 'none' match nothing", () => {
    expect(matchSourceList(url, [], page)).toBeNull();
    expect(matchSourceList(url, ["'none'"], page)).toBeNull();
    expect(matchSourceList(url, ["'NONE'"], page)).toBeNull();
  });
  it("'none' is ignored next to other sources", () => {
    expect(matchSourceList(url, ["'none'", "https://a.example"], page)).toBe("https://a.example");
  });
});

describe("a blob: page URL", () => {
  it("matches against the origin inside it (§ 6.7.2.8)", () => {
    const blobPage = new URL("blob:https://shop.example/1");
    expect(matches("wss://shop.example/live", "'self'", blobPage)).toBe(true);
    expect(matches("https://shop.example/app.js", "shop.example", blobPage)).toBe(true);
    // * also matches the page's own scheme: https here, not blob.
    expect(matches("blob:https://shop.example/2", "*", blobPage)).toBe(false);
  });
});

describe("'self' on an opaque origin", () => {
  it("matches nothing, because an opaque origin equals no other origin", () => {
    const filePage = new URL("file:///home/a/index.html");
    expect(matches("file:///home/a/app.js", "'self'", filePage)).toBe(false);
  });
  it("matches nothing from an opaque page URL that has a host, even over https", () => {
    const filePage = new URL("file://shop.example/index.html");
    const result = matchExpression(new URL("https://shop.example/app.js"), "'self'", filePage, 0);
    expect(result.matches).toBe(false);
    expect(result.steps.at(-1)).toBe(
      "The page has an opaque origin (file:, data:, about:), so 'self' matches no URL.",
    );
  });
  it("matches nothing from a data: page, and says why", () => {
    const dataPage = new URL("data:text/html,<p>x</p>");
    const result = matchExpression(new URL("data:text/html,<p>x</p>"), "'self'", dataPage, 0);
    expect(result.matches).toBe(false);
    expect(result.steps.at(-1)).toBe(
      "The page has an opaque origin (file:, data:, about:), so 'self' matches no URL.",
    );
  });
});
