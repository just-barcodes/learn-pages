import { highlightPolicy } from "../csp/highlight";

/** A policy with each token coloured by kind. Reads as plain text to assistive technology. */
export function PolicyText({ serializedPolicy }: { serializedPolicy: string }) {
  return (
    <>
      {highlightPolicy(serializedPolicy).map((t, i) =>
        t.type === "plain" ? (
          t.text
        ) : (
          <span key={i} className={`tok tok--${t.type}`}>
            {t.text}
          </span>
        ),
      )}
    </>
  );
}
