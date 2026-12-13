import { useId, useMemo, useState } from "react";
import type { Diagnostic } from "../csp/diagnose";
import { diagnose } from "../csp/diagnose";
import type { ResourceKind } from "../csp/evaluate";
import { checkPage, summarize } from "../csp/page";
import type { Delivery, Disposition } from "../csp/policy";
import { parsePolicy } from "../csp/policy";
import { DEFAULT_PRESET, NONCE, PAGE_URL, PRESETS, RESOURCES } from "../csp/sample";
import { PLAIN_TEXT_INPUT_PROPS } from "./inputs";
import { ResourceRow } from "./ResourceRow";
import "./playground.css";

interface DeliveryOption {
  id: string;
  label: string;
  hint: string;
  delivery: Delivery;
  disposition: Disposition;
}

/** Report-only cannot be delivered in <meta>, so there are three valid ways, not four. */
const DELIVERY_OPTIONS: DeliveryOption[] = [
  {
    id: "enforce",
    label: "Content-Security-Policy",
    hint: "header, enforced",
    delivery: "header",
    disposition: "enforce",
  },
  {
    id: "report",
    label: "Content-Security-Policy-Report-Only",
    hint: "header, nothing blocked",
    delivery: "header",
    disposition: "report",
  },
  {
    id: "meta",
    label: '<meta http-equiv="Content-Security-Policy">',
    hint: "in the HTML",
    delivery: "meta",
    disposition: "enforce",
  },
];

const MIN_POLICY_ROWS = 5;

const DIAGNOSTIC_LABEL: Record<Diagnostic["level"], string> = { warning: "Warning", note: "Note" };

const GROUP_TITLES = [
  "Scripts",
  "Styles",
  "Images, fonts, connections, frames",
  "Document and navigation",
] as const;

/** A Record, so that a new kind does not compile until it has a group. */
const GROUP_OF_KIND: Record<ResourceKind, (typeof GROUP_TITLES)[number]> = {
  script: "Scripts",
  "inline-script": "Scripts",
  "script-attr": "Scripts",
  eval: "Scripts",
  worker: "Scripts",
  style: "Styles",
  "inline-style": "Styles",
  "style-attr": "Styles",
  img: "Images, fonts, connections, frames",
  font: "Images, fonts, connections, frames",
  connect: "Images, fonts, connections, frames",
  frame: "Images, fonts, connections, frames",
  form: "Document and navigation",
  base: "Document and navigation",
};

export function Playground() {
  const [serializedPolicy, setSerializedPolicy] = useState(DEFAULT_PRESET.serializedPolicy);
  const [option, setOption] = useState(DELIVERY_OPTIONS[0]);
  const { delivery, disposition } = option;
  const policyId = useId();

  const diagnostics = useMemo(
    () => diagnose(serializedPolicy, delivery),
    [serializedPolicy, delivery],
  );
  const checks = useMemo(
    () =>
      checkPage(RESOURCES, parsePolicy(serializedPolicy), {
        pageUrl: PAGE_URL,
        delivery,
        disposition,
      }),
    [serializedPolicy, delivery, disposition],
  );
  const summary = summarize(checks);
  const isReportOnly = disposition === "report";

  return (
    <div className="pg">
      <div className="pg__controls">
        <div className="pg__presets" role="group" aria-label="Example policies">
          <span className="pg__caption" aria-hidden="true">
            Examples
          </span>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="chip"
              aria-pressed={serializedPolicy === p.serializedPolicy}
              onClick={() => setSerializedPolicy(p.serializedPolicy)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <fieldset className="pg__modes">
          <legend className="pg__caption">Delivered as</legend>
          {DELIVERY_OPTIONS.map((o) => (
            <label key={o.id} className="radio">
              <input
                type="radio"
                name="delivery"
                value={o.id}
                checked={option.id === o.id}
                onChange={() => setOption(o)}
              />
              <code>{o.label}</code> <span className="radio__hint">{o.hint}</span>
            </label>
          ))}
        </fieldset>

        <label htmlFor={policyId} className="pg__caption">
          Policy
        </label>
        <textarea
          id={policyId}
          className="pg__policy"
          value={serializedPolicy}
          onChange={(e) => setSerializedPolicy(e.target.value)}
          {...PLAIN_TEXT_INPUT_PROPS}
          rows={Math.max(MIN_POLICY_ROWS, serializedPolicy.split("\n").length + 1)}
          aria-describedby={
            diagnostics.length > 0 ? `${policyId}-help ${policyId}-notes` : `${policyId}-help`
          }
        />
        <p id={`${policyId}-help`} className="pg__help">
          Edit freely. Directives are separated by <code>;</code>, line breaks are just whitespace.
          The page&rsquo;s nonce is <code>{NONCE}</code>.
        </p>

        {/* The notes change while the reader types, and aria-describedby is read only on focus. */}
        <p className="visually-hidden" aria-live="polite" data-testid="notes-count">
          {diagnostics.length === 0
            ? ""
            : `${diagnostics.length} ${diagnostics.length === 1 ? "note" : "notes"} on this policy.`}
        </p>
        {diagnostics.length > 0 && (
          <ul id={`${policyId}-notes`} className="diagnostics" aria-label="Notes on this policy">
            {diagnostics.map((d, i) => (
              <li key={i} className={`diagnostic diagnostic--${d.level}`}>
                <span className="diagnostic__level">{DIAGNOSTIC_LABEL[d.level]}</span> {d.message}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="pg__results">
        {/* The summary is live, not the policy text, so typing does not read the policy out. */}
        <p className="pg__summary" aria-live="polite">
          <strong>
            {summary.violationCount} of {checks.length}{" "}
            {isReportOnly ? "reported, none blocked" : "blocked"}.
          </strong>{" "}
          {isReportOnly
            ? `Report-only: every injected payload still runs.`
            : `Injected payloads stopped: ${summary.injectedStoppedCount} of ${summary.injectedCount}. Legitimate features broken: ${summary.legitimateBrokenCount}.`}
        </p>
        <p className="pg__page">
          Page: <code>{PAGE_URL}</code>
        </p>
        {GROUP_TITLES.map((title) => (
          <section key={title} className="pg__group" aria-label={title}>
            <h3 className="pg__group-title">{title}</h3>
            <ul className="rows">
              {checks
                .filter((check) => GROUP_OF_KIND[check.resource.kind] === title)
                .map((check) => (
                  <ResourceRow key={check.resource.id} check={check} />
                ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
