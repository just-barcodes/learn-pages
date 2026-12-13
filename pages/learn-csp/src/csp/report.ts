// Violation reports, as in CSP Level 3 § 5.3 to § 5.5.
// https://w3c.github.io/webappsec-csp/#reporting

import type { EvalContext, Resource, Verdict } from "./evaluate";
import { hasKeyword } from "./expression";
import { parseUrl } from "./match";
import type { Disposition, Policy } from "./policy";
import { getDirective, serializePolicy } from "./policy";

export interface ReportContext extends EvalContext {
  disposition: Disposition;
}

/** § 2.4: the sample holds the first 40 characters of the inline code or compiled string. */
export const SAMPLE_LENGTH = 40;
/** The sample page is served with 200 OK. */
export const PAGE_STATUS = 200;

export interface ReportRequest {
  format: "reporting-api" | "report-uri";
  contentType: string;
  /** Where the POSTs go: one endpoint name, or each report-uri URL (one POST per URL). */
  destinations: string[];
  body: unknown;
}

/** § 5.4 Strip URL for use in reports. */
export function stripUrl(raw: string): string {
  const url = new URL(raw);
  const scheme = url.protocol.slice(0, -1);
  if (scheme !== "http" && scheme !== "https") return scheme;
  url.hash = "";
  url.username = "";
  url.password = "";
  return url.href;
}

/** § 5.2: "inline" and "eval" stand for code that has no URL. An injected <base> is also reported as "inline" (§ 6.3.1.1). */
function blockedTarget(resource: Resource): { blockedUrl: string; isCode: boolean } {
  if (resource.kind === "eval") return { blockedUrl: "eval", isCode: true };
  if (resource.kind === "base") return { blockedUrl: "inline", isCode: false };
  if (!resource.url) return { blockedUrl: "inline", isCode: true };
  return { blockedUrl: stripUrl(resource.url), isCode: false };
}

/** What a report says about one violation, whichever format carries it. */
interface ViolationFields {
  documentUrl: string;
  blockedUrl: string;
  effectiveDirective: string;
  originalPolicy: string;
  disposition: Disposition;
  sample: string;
  /** Where the violation happened, or null when the browser knows no script location. */
  source: { file: string; line: number; column: number } | null;
}

/** Why a violation sends no report. */
export type NoReportReason =
  "no-endpoint" | "report-uri-ignored-in-meta" | "empty-report-to" | "no-valid-report-uri";

/** What happens to the report of a violation: the request, or why none is sent. */
export type ReportResult =
  { sent: true; request: ReportRequest } | { sent: false; reason: NoReportReason };

const sent = (request: ReportRequest): ReportResult => ({ sent: true, request });
const notSent = (reason: NoReportReason): ReportResult => ({ sent: false, reason });

/**
 * The report the browser would send for this verdict (§ 5.5), or why it sends none.
 * Null when nothing violates.
 */
export function buildReport(
  resource: Resource,
  verdict: Verdict,
  policy: Policy,
  ctx: ReportContext,
): ReportResult | null {
  if (!verdict.violates) return null;
  const { delivery } = ctx;
  const reportTo = getDirective(policy, "report-to", delivery);
  const reportUri = getDirective(policy, "report-uri", delivery);
  // report-to takes over from report-uri even without a value; an empty name matches no endpoint.
  if (reportTo)
    return reportTo.value.length === 0
      ? notSent("empty-report-to")
      : sent(
          reportingApiRequest(reportTo.value[0], violationFields(resource, verdict, policy, ctx)),
        );
  // § 5.5 sends one request per report-uri token, parsed as a URL against the page.
  if (reportUri) {
    const urls = reportUri.value.flatMap((token) => parseUrl(token, ctx.pageUrl)?.href ?? []);
    return urls.length === 0
      ? notSent("no-valid-report-uri")
      : sent(reportUriRequest(urls, violationFields(resource, verdict, policy, ctx)));
  }
  // § 3.3: a <meta> policy ignores report-uri.
  const isReportUriIgnored =
    delivery === "meta" && getDirective(policy, "report-uri", "header") !== undefined;
  return notSent(isReportUriIgnored ? "report-uri-ignored-in-meta" : "no-endpoint");
}

function violationFields(
  resource: Resource,
  verdict: Verdict,
  policy: Policy,
  ctx: ReportContext,
): ViolationFields {
  const { pageUrl, delivery, disposition } = ctx;
  const governingDirective = verdict.governing
    ? getDirective(policy, verdict.governing, delivery)
    : undefined;
  const wantsSample = hasKeyword(governingDirective?.value ?? [], "'report-sample'");
  const target = blockedTarget(resource);
  return {
    documentUrl: stripUrl(pageUrl),
    blockedUrl: target.blockedUrl,
    effectiveDirective: verdict.effectiveDirective,
    originalPolicy: serializePolicy(policy),
    disposition,
    sample:
      wantsSample && target.isCode
        ? (resource.compiledSource ?? resource.content ?? "").slice(0, SAMPLE_LENGTH)
        : "",
    source: resource.sourceFile
      ? {
          file: stripUrl(resource.sourceFile),
          line: resource.line ?? 0,
          column: resource.column ?? 0,
        }
      : null,
  };
}

/** The browser's User-Agent header, shortened: the page does not know the reader's browser. */
const USER_AGENT = "Mozilla/5.0 (…)";

/** § 5.5: a report delivered through the Reporting API to a report-to endpoint. */
function reportingApiRequest(endpoint: string, fields: ViolationFields): ReportRequest {
  const { documentUrl, source } = fields;
  return {
    format: "reporting-api",
    contentType: "application/reports+json",
    destinations: [endpoint],
    body: [
      {
        type: "csp-violation",
        age: 0,
        url: documentUrl,
        user_agent: USER_AGENT,
        body: {
          documentURL: documentUrl,
          referrer: "",
          blockedURL: fields.blockedUrl,
          effectiveDirective: fields.effectiveDirective,
          originalPolicy: fields.originalPolicy,
          sourceFile: source?.file ?? null,
          sample: fields.sample,
          disposition: fields.disposition,
          statusCode: PAGE_STATUS,
          lineNumber: source?.line ?? null,
          columnNumber: source?.column ?? null,
        },
      },
    ],
  };
}

/** § 5.5, deprecated: the JSON body POSTed to each report-uri URL. */
function reportUriRequest(urls: string[], fields: ViolationFields): ReportRequest {
  const { source } = fields;
  return {
    format: "report-uri",
    contentType: "application/csp-report",
    destinations: urls,
    body: {
      "csp-report": {
        "document-uri": fields.documentUrl,
        referrer: "",
        "blocked-uri": fields.blockedUrl,
        "effective-directive": fields.effectiveDirective,
        "violated-directive": fields.effectiveDirective,
        "original-policy": fields.originalPolicy,
        disposition: fields.disposition,
        "status-code": PAGE_STATUS,
        "script-sample": fields.sample,
        ...(source && {
          "source-file": source.file,
          "line-number": source.line,
          "column-number": source.column,
        }),
      },
    },
  };
}
