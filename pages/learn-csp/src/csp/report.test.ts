import { describe, expect, it } from "vitest";
import { evaluate } from "./evaluate";
import type { Delivery, Disposition } from "./policy";
import { parsePolicy } from "./policy";
import { buildReport, stripUrl } from "./report";
import { PAGE_URL, RESOURCES } from "./sample";

const byId = (id: string) => RESOURCES.find((r) => r.id === id)!;

function resultFor(
  id: string,
  serializedPolicy: string,
  disposition: Disposition = "enforce",
  delivery: Delivery = "header",
) {
  const policy = parsePolicy(serializedPolicy);
  const r = byId(id);
  const ctx = { pageUrl: PAGE_URL, delivery, disposition };
  return buildReport(r, evaluate(r, policy, ctx), policy, ctx);
}

/** The request sent for a violation; null when none is sent. */
function reportFor(...args: Parameters<typeof resultFor>) {
  const result = resultFor(...args);
  return result?.sent ? result.request : null;
}

/** Why no report is sent for a violation. */
function reasonFor(...args: Parameters<typeof resultFor>) {
  const result = resultFor(...args);
  return result && !result.sent ? result.reason : null;
}

const reportingApiBody = (req: ReturnType<typeof reportFor>) =>
  (req!.body as { body: Record<string, unknown> }[])[0].body;

describe("stripUrl (§ 5.4)", () => {
  it("drops the fragment and credentials, and reduces other schemes to the scheme", () => {
    expect(stripUrl("https://u:p@a.example/x?q=1#frag")).toBe("https://a.example/x?q=1");
    expect(stripUrl("data:image/png;base64,AAAA")).toBe("data");
    expect(stripUrl("wss://a.example/live")).toBe("wss");
  });
});

describe("buildReport", () => {
  it("sends nothing without report-to or report-uri", () => {
    expect(reasonFor("xss-cdn", "script-src 'none'")).toBe("no-endpoint");
    expect(reasonFor("xss-cdn", "script-src 'none'", "enforce", "meta")).toBe("no-endpoint");
  });

  it("returns null for a resource the policy allows", () => {
    expect(resultFor("xss-cdn", "script-src *; report-to csp")).toBeNull();
  });

  it("uses the Reporting API format with report-to", () => {
    const policy = "script-src 'nonce-a' 'strict-dynamic'; report-to csp";
    const req = reportFor("xss-cdn", policy);
    expect(req).toMatchObject({
      format: "reporting-api",
      contentType: "application/reports+json",
      destinations: ["csp"],
    });
    const [report] = req!.body as { type: string; body: Record<string, unknown> }[];
    expect(report.type).toBe("csp-violation");
    expect(report.body).toMatchObject({
      documentURL: PAGE_URL,
      blockedURL: byId("xss-cdn").url,
      effectiveDirective: "script-src-elem",
      originalPolicy: policy,
      disposition: "enforce",
      sample: "",
      sourceFile: null,
      lineNumber: null,
      statusCode: 200,
    });
  });

  it("prefers report-to over report-uri", () => {
    const req = reportFor("eval", "script-src 'self'; report-uri /csp; report-to csp");
    expect(req?.format).toBe("reporting-api");
  });

  it("uses the legacy format with report-uri only", () => {
    const policy = "script-src 'self' 'report-sample'; report-uri /csp";
    const r = byId("xss-inline");
    const req = reportFor("xss-inline", policy, "report");
    expect(req).toMatchObject({ format: "report-uri", contentType: "application/csp-report" });
    expect((req!.body as { "csp-report": unknown })["csp-report"]).toEqual({
      "document-uri": PAGE_URL,
      referrer: "",
      "blocked-uri": "inline",
      "effective-directive": "script-src-elem",
      "violated-directive": "script-src-elem",
      "original-policy": policy,
      disposition: "report",
      "status-code": 200,
      "script-sample": r.content!.slice(0, 40),
      "source-file": r.sourceFile,
      "line-number": r.line,
      "column-number": r.column,
    });
  });

  it("leaves the location out of a legacy report when the script has none", () => {
    const body = (
      reportFor("xss-cdn", "script-src 'self'; report-uri /csp")!.body as {
        "csp-report": object;
      }
    )["csp-report"];
    for (const key of ["source-file", "line-number", "column-number"])
      expect(body).not.toHaveProperty(key);
    expect(body).toMatchObject({ "blocked-uri": byId("xss-cdn").url });
  });

  it("samples the compiled string of eval with 'report-sample' (§ 4.4.1)", () => {
    const body = reportingApiBody(
      reportFor("eval", "script-src 'self' 'report-sample'; report-to csp"),
    );
    expect(body).toMatchObject({ sample: byId("eval").compiledSource!.slice(0, 40) });
    expect((body as { sample: string }).sample).toMatch(/^function anonymous\(it\n\) \{\n/);
  });

  it("reports eval as 'eval'", () => {
    expect(reportingApiBody(reportFor("eval", "script-src 'self'; report-to csp"))).toMatchObject({
      blockedURL: "eval",
      effectiveDirective: "script-src",
    });
  });

  it("reports an injected <base> as inline", () => {
    const req = reportFor("base", "base-uri 'none'; report-to csp");
    expect(reportingApiBody(req).blockedURL).toBe("inline");
  });

  it("samples the first 40 characters of inline code only with 'report-sample'", () => {
    const inlineCode = byId("xss-inline").content!;
    const withSample = reportFor("xss-inline", "script-src 'self' 'report-sample'; report-to csp");
    expect(reportingApiBody(withSample).sample).toBe(inlineCode.slice(0, 40));
    const without = reportFor("xss-inline", "script-src 'self'; report-to csp");
    expect(reportingApiBody(without).sample).toBe("");
  });

  it("never samples an external URL", () => {
    const req = reportFor("xss-cdn", "script-src 'self' 'report-sample'; report-to csp");
    expect(reportingApiBody(req).sample).toBe("");
  });

  it("gives the source location when the browser knows it", () => {
    const r = byId("xss-inline");
    const req = reportFor("xss-inline", "script-src 'self'; report-to csp", "report");
    expect(reportingApiBody(req)).toMatchObject({
      sourceFile: PAGE_URL,
      lineNumber: r.line,
      columnNumber: r.column,
      disposition: "report",
    });
  });

  it("sends nothing for report-to without a value, and skips report-uri (§ 5.5)", () => {
    expect(reasonFor("xss-cdn", "script-src 'self'; report-to")).toBe("empty-report-to");
    expect(reasonFor("xss-cdn", "script-src 'self'; report-to; report-uri /csp")).toBe(
      "empty-report-to",
    );
  });

  it.each(["script-src 'self'; report-uri", "script-src 'self'; report-uri https://"])(
    "sends nothing for report-uri without a valid URL: %s",
    (policy) => {
      expect(reasonFor("xss-cdn", policy)).toBe("no-valid-report-uri");
    },
  );

  it("skips report-uri tokens that are not URLs", () => {
    expect(reportFor("xss-cdn", "script-src 'self'; report-uri https:// /csp")).toMatchObject({
      destinations: ["https://shop.example/csp"],
    });
  });

  it("sends to each report-uri URL, resolved against the page", () => {
    expect(
      reportFor("xss-cdn", "script-src 'self'; report-uri /a https://r.example/b"),
    ).toMatchObject({
      format: "report-uri",
      destinations: ["https://shop.example/a", "https://r.example/b"],
    });
  });

  it("ignores report-uri in a <meta> policy, but not report-to", () => {
    expect(reasonFor("xss-cdn", "script-src 'self'; report-uri /csp", "enforce", "meta")).toBe(
      "report-uri-ignored-in-meta",
    );
    expect(
      reportFor("xss-cdn", "script-src 'self'; report-uri /csp; report-to csp", "enforce", "meta")
        ?.format,
    ).toBe("reporting-api");
  });
});
