import type { ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Replaces the default "code" class. Pass "code code--small" to keep the base styles. */
  className?: string;
  testId?: string;
}

/** A code block. Long lines wrap (see .code), so it never scrolls sideways. */
export function Code({ children, className = "code", testId }: Props) {
  return (
    <pre className={className} data-testid={testId}>
      <code>{children}</code>
    </pre>
  );
}
