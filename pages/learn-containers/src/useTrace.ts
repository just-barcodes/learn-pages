import { useState } from "react";
import { DOCKER_TRACE, PODMAN_TRACE, type Tool } from "./content";

/** Step state for the run trace sketch, used by the Terminal and Stack directions. */
export function useTrace() {
  const [tool, setTool] = useState<Tool>("docker");
  const [stepIndex, setStepIndex] = useState(0);
  const steps = tool === "docker" ? DOCKER_TRACE : PODMAN_TRACE;
  return {
    tool,
    steps,
    stepIndex,
    current: steps[stepIndex],
    setStepIndex,
    switchTool: (next: Tool) => {
      setTool(next);
      setStepIndex(0);
    },
    next: () => setStepIndex((i) => Math.min(i + 1, steps.length - 1)),
    prev: () => setStepIndex((i) => Math.max(i - 1, 0)),
  };
}
