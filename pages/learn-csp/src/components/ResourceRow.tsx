import { Fragment } from "react";
import type { ReactNode } from "react";
import type { FallbackState } from "../csp/evaluate";
import type { Outcome, PageCheck } from "../csp/page";
import type { NoReportReason, ReportRequest } from "../csp/report";
import { Code } from "./Code";

const OUTCOME_LABEL: Record<Outcome, string> = {
  allowed: "Allowed",
  blocked: "Blocked",
  reported: "Reported",
};

const STATE_LABEL: Record<FallbackState, string> = {
  decides: "decides",
  "not-set": "not set",
  "not-consulted": "not consulted",
};

export function ResourceRow({ check }: { check: PageCheck }) {
  const { resource, verdict, outcome, report } = check;
  const hasHash = resource.sha256 !== undefined;
  return (
    <li className={`row row--${outcome}`} data-resource={resource.id}>
      <div className="row__head">
        <span className={`verdict verdict--${outcome}`}>{OUTCOME_LABEL[outcome]}</span>
        <span className="row__label">{resource.label}</span>
        {resource.injected && <span className="tag-injected">injected</span>}
        <code className="row__directive">{verdict.governing ?? verdict.effectiveDirective}</code>
      </div>
      <Code className="row__snippet">{resource.snippet}</Code>
      <p className="row__reason">{verdict.reason}</p>
      <details className="row__more">
        <summary>
          Fallback list{hasHash ? ", hash" : ""}
          {report !== null ? ", report" : ""}
        </summary>
        <ol className="fallback" aria-label="Fallback list, most specific first">
          {verdict.fallbackList.map(({ name, state }) => (
            <li key={name} className={`fallback__step fallback__step--${state}`}>
              <code>{name}</code> <span className="fallback__state">{STATE_LABEL[state]}</span>
            </li>
          ))}
        </ol>
        {hasHash && (
          <p className="row__hash">
            Hash of the content: <code>&apos;sha256-{resource.sha256}&apos;</code>
          </p>
        )}
        {report &&
          (report.sent ? (
            <ReportView request={report.request} />
          ) : (
            <NoReportView reason={report.reason} />
          ))}
      </details>
    </li>
  );
}

const NO_REPORT_TEXT: Record<NoReportReason, ReactNode> = {
  "no-endpoint": (
    <>
      the policy has neither <code>report-to</code> nor <code>report-uri</code>
    </>
  ),
  "report-uri-ignored-in-meta": (
    <>
      a <code>&lt;meta&gt;</code> policy ignores <code>report-uri</code>
    </>
  ),
  "empty-report-to": (
    <>
      <code>report-to</code> names no endpoint, and it replaces <code>report-uri</code>
    </>
  ),
  "no-valid-report-uri": (
    <>
      <code>report-uri</code> lists no valid URL
    </>
  ),
};

function NoReportView({ reason }: { reason: NoReportReason }) {
  return (
    <p className="row__report-none">
      No report is sent: {NO_REPORT_TEXT[reason]}. The browser still logs the violation in the
      console and fires a <code>securitypolicyviolation</code> event.
    </p>
  );
}

function ReportView({ request }: { request: ReportRequest }) {
  return (
    <div className="row__report">
      <p>
        {request.format === "reporting-api" ? (
          <>
            POST to the endpoint named <code>{request.destinations[0]}</code> in the{" "}
            <code>Reporting-Endpoints</code> header,{" "}
            <code>Content-Type: {request.contentType}</code>:
          </>
        ) : (
          <>
            {request.destinations.length > 1 ? "One POST to each of " : "POST to "}
            {request.destinations.map((url, i) => (
              <Fragment key={i}>
                {i > 0 && ", "}
                <code>{url}</code>
              </Fragment>
            ))}
            , <code>Content-Type: {request.contentType}</code>:
          </>
        )}
      </p>
      <Code className="code code--small">{JSON.stringify(request.body, null, 2)}</Code>
    </div>
  );
}
