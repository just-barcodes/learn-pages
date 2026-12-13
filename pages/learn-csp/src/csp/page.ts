// Checking every resource of a page against one policy, and what the reader sees for each.

import type { Resource, Verdict } from "./evaluate";
import { evaluate } from "./evaluate";
import type { Disposition, Policy } from "./policy";
import type { ReportContext, ReportResult } from "./report";
import { buildReport } from "./report";

export type Outcome = "allowed" | "blocked" | "reported";

/** A violation of a report-only policy is reported, and the resource still loads. */
export function outcomeOf(verdict: Verdict, disposition: Disposition): Outcome {
  if (!verdict.violates) return "allowed";
  return disposition === "report" ? "reported" : "blocked";
}

export interface PageCheck {
  resource: Resource;
  verdict: Verdict;
  outcome: Outcome;
  /** The report the browser would send, or why it sends none. Null when nothing violates. */
  report: ReportResult | null;
}

export function checkPage(resources: Resource[], policy: Policy, ctx: ReportContext): PageCheck[] {
  return resources.map((resource) => {
    const verdict = evaluate(resource, policy, ctx);
    return {
      resource,
      verdict,
      outcome: outcomeOf(verdict, ctx.disposition),
      report: buildReport(resource, verdict, policy, ctx),
    };
  });
}

export interface Summary {
  violationCount: number;
  injectedCount: number;
  injectedStoppedCount: number;
  legitimateBrokenCount: number;
}

/** Totals for a page: how many injected payloads the policy stopped, and what it broke. */
export function summarize(checks: PageCheck[]): Summary {
  const injected = checks.filter((c) => c.resource.injected);
  return {
    violationCount: checks.filter((c) => c.verdict.violates).length,
    injectedCount: injected.length,
    injectedStoppedCount: injected.filter((c) => c.outcome === "blocked").length,
    legitimateBrokenCount: checks.filter((c) => !c.resource.injected && c.outcome === "blocked")
      .length,
  };
}
