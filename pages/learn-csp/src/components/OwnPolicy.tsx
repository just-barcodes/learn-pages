import { useState } from "react";
import { PolicyCode } from "./PolicyCode";

/** The policy this document was delivered with, read from its own <meta> element. */
function readOwnSerializedPolicy(doc: Document): string {
  return (
    doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute("content") ?? ""
  );
}

export function OwnPolicy() {
  const [serializedPolicy] = useState(() => readOwnSerializedPolicy(document));

  if (serializedPolicy === "")
    return (
      <p className="muted">
        No policy found. You are looking at the development server, which runs without one; the
        production build adds it.
      </p>
    );
  return <PolicyCode serializedPolicy={serializedPolicy} testId="own-policy" />;
}
