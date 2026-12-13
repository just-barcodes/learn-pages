import { describe, expect, it } from "vitest";
import type { Resource } from "./evaluate";
import { evaluate } from "./evaluate";
import { checkPage, outcomeOf, summarize } from "./page";
import { parsePolicy } from "./policy";
import { PAGE_URL } from "./sample";

const ctx = { pageUrl: PAGE_URL, delivery: "header" as const, disposition: "enforce" as const };
const script = (extra: Partial<Resource> = {}): Resource => ({
  id: "r",
  label: "r",
  snippet: "",
  parserInserted: true,
  injected: false,
  kind: "script",
  url: "https://cdn.example/lib.js",
  ...extra,
});
const verdict = (policy: string) => evaluate(script(), parsePolicy(policy), ctx);

describe("outcomeOf", () => {
  it("a violation is blocked when enforced and reported in report-only", () => {
    expect(outcomeOf(verdict("script-src 'none'"), "enforce")).toBe("blocked");
    expect(outcomeOf(verdict("script-src 'none'"), "report")).toBe("reported");
    expect(outcomeOf(verdict("script-src *"), "report")).toBe("allowed");
  });
});

describe("checkPage", () => {
  it("builds no report for an allowed resource, even with an endpoint", () => {
    const [check] = checkPage([script()], parsePolicy("script-src *; report-to csp"), ctx);
    expect(check).toMatchObject({ outcome: "allowed", report: null });
  });
  it("builds a report for a violation when the policy names an endpoint", () => {
    const [check] = checkPage([script()], parsePolicy("script-src 'none'; report-to csp"), ctx);
    expect(check.outcome).toBe("blocked");
    expect(check.report).toMatchObject({ sent: true, request: { destinations: ["csp"] } });
  });
  it("says why a violation in a <meta> policy sends no report to report-uri", () => {
    const policy = parsePolicy("script-src 'none'; report-uri /r");
    const [check] = checkPage([script()], policy, { ...ctx, delivery: "meta" });
    expect(check.report).toEqual({ sent: false, reason: "report-uri-ignored-in-meta" });
  });
});

describe("summarize", () => {
  const resources = [
    script({ injected: true }),
    script({ injected: true, url: "https://a.example/x.js" }),
    script(),
  ];
  const policy = parsePolicy("script-src https://a.example");
  it("counts stopped payloads and broken features", () => {
    expect(summarize(checkPage(resources, policy, ctx))).toEqual({
      violationCount: 2,
      injectedCount: 2,
      injectedStoppedCount: 1,
      legitimateBrokenCount: 1,
    });
  });
  it("stops nothing in report-only", () => {
    const checks = checkPage(resources, policy, { ...ctx, disposition: "report" });
    expect(summarize(checks)).toMatchObject({
      injectedStoppedCount: 0,
      legitimateBrokenCount: 0,
      violationCount: 2,
    });
  });
});
