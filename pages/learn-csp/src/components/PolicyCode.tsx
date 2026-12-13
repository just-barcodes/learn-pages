import { wrapPolicy } from "../csp/highlight";
import { Code } from "./Code";
import { PolicyText } from "./PolicyText";

interface Props {
  serializedPolicy: string;
  /** A header name to print before the policy. The directives below it are indented. */
  header?: string;
  testId?: string;
}

/** A highlighted policy as a code block, one directive per line. */
export function PolicyCode({ serializedPolicy, header, testId }: Props) {
  return (
    <Code testId={testId}>
      {header && `${header}: `}
      <PolicyText serializedPolicy={wrapPolicy(serializedPolicy, header ? "  " : "")} />
    </Code>
  );
}
