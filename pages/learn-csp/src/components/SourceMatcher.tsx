import { Fragment, useId, useState } from "react";
import { matchExpression, parseUrl } from "../csp/match";
import { trimAsciiWhitespace } from "../csp/policy";
import { PAGE_URL } from "../csp/sample";
import { PLAIN_TEXT_INPUT_PROPS } from "./inputs";
import "./matcher.css";

const CHIP_URL_MAX_LENGTH = 34;

const EXAMPLES: [string, string][] = [
  ["'self'", "wss://shop.example/live"],
  ["'self'", "https://cdn.shop.example/app.js"],
  ["*.shop.example", "https://shop.example/app.js"],
  ["self", "https://shop.example/app.js"],
  ["*", "data:image/png;base64,iVBORw0KGgo"],
  ["http:", "https://cdn.example.net/lib.js"],
  ["cdn.example.net", "http://cdn.example.net/lib.js"],
  ["https://cdn.example.net/js/", "https://cdn.example.net/js/app.js"],
  ["https://cdn.example.net/js", "https://cdn.example.net/js/app.js"],
  ["https://cdn.example.net", "https://cdn.example.net:8443/app.js"],
];

interface Field {
  key: string;
  label: string;
  value: string;
  setValue: (value: string) => void;
  /** What is wrong with the value, or null when it is usable. */
  error: string | null;
}

/** One source expression against one URL, with the spec's checks spelled out. */
export function SourceMatcher() {
  const [expression, setExpression] = useState("*.shop.example");
  const [requestedUrl, setRequestedUrl] = useState("https://shop.example/app.js");
  const [pageUrl, setPageUrl] = useState(PAGE_URL);
  const id = useId();

  const parsedRequestedUrl = parseUrl(requestedUrl);
  const parsedPageUrl = parseUrl(pageUrl);
  const fields: Field[] = [
    {
      key: "expression",
      label: "Source expression",
      value: expression,
      setValue: setExpression,
      error: trimAsciiWhitespace(expression) === "" ? "Enter a source expression." : null,
    },
    {
      key: "url",
      label: "Requested URL",
      value: requestedUrl,
      setValue: setRequestedUrl,
      error: parsedRequestedUrl === null ? "Enter an absolute requested URL." : null,
    },
    {
      key: "page",
      label: "Page URL (defines 'self')",
      value: pageUrl,
      setValue: setPageUrl,
      error: parsedPageUrl === null ? "Enter an absolute page URL." : null,
    },
  ];
  const invalidFields = fields.filter((f) => f.error !== null);
  const result =
    parsedRequestedUrl && parsedPageUrl && invalidFields.length === 0
      ? matchExpression(parsedRequestedUrl, trimAsciiWhitespace(expression), parsedPageUrl)
      : null;

  return (
    <div className="matcher">
      <div className="matcher__fields">
        {fields.map((f) => (
          <Fragment key={f.key}>
            <label htmlFor={`${id}-${f.key}`}>{f.label}</label>
            <input
              id={`${id}-${f.key}`}
              value={f.value}
              onChange={(event) => f.setValue(event.target.value)}
              {...PLAIN_TEXT_INPUT_PROPS}
              aria-invalid={f.error !== null}
              aria-describedby={f.error === null ? undefined : `${id}-${f.key}-error`}
            />
          </Fragment>
        ))}
      </div>

      <div className="matcher__result">
        {/* Only the verdict is live, so typing does not re-announce every step. */}
        <div aria-live="polite">
          {invalidFields.map((f) => (
            <p key={f.key} className="matcher__verdict" id={`${id}-${f.key}-error`}>
              {f.error}
            </p>
          ))}
          {result && (
            <p
              className={`matcher__verdict matcher__verdict--${result.matches ? "allowed" : "blocked"}`}
            >
              {result.matches ? "Matches" : "Does not match"}
            </p>
          )}
        </div>
        {result && (
          <ol className="matcher__steps">
            {result.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        )}
      </div>

      <div className="matcher__examples" role="group" aria-label="Try an example">
        <span className="matcher__caption" aria-hidden="true">
          Try
        </span>
        {EXAMPLES.map(([exampleExpression, exampleUrl]) => (
          <button
            key={exampleExpression + exampleUrl}
            type="button"
            className="chip chip--mono"
            onClick={() => {
              setExpression(exampleExpression);
              setRequestedUrl(exampleUrl);
              setPageUrl(PAGE_URL);
            }}
          >
            {exampleExpression} →{" "}
            {exampleUrl.length > CHIP_URL_MAX_LENGTH
              ? `${exampleUrl.slice(0, CHIP_URL_MAX_LENGTH - 1)}…`
              : exampleUrl}
          </button>
        ))}
      </div>
    </div>
  );
}
