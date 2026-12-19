import { useState } from "react";
import { DEFAULT_SETTINGS, commandLine } from "../logic/isolation";
import { restartOutcome, traceFor, type TraceStep, type Tool } from "../logic/trace";
import { renderTree } from "../logic/tree";
import { ActionButton } from "./bits";

interface Props {
  tool: Tool;
  stepIndex: number;
  onTool: (tool: Tool) => void;
  onStepIndex: (stepIndex: number) => void;
}

const SIZER_STEPS = (["docker", "podman"] as const).flatMap((t) =>
  traceFor(t).map((step, index, all) => ({ step, index, count: all.length })),
);

function StepText({ step, index, count }: { step: TraceStep; index: number; count: number }) {
  return (
    <>
      <p className="trace-pos">
        Step {index + 1} of {count}: <strong>{step.actor}</strong>
      </p>
      <p className="trace-call">
        <code>{step.call}</code>
      </p>
      <p>{step.text}</p>
    </>
  );
}

/** Steps through docker run or rootless podman run, hop by hop. */
export function RunTrace({ tool, stepIndex, onTool, onStepIndex }: Props) {
  const steps = traceFor(tool);
  const current = steps[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;
  const [liveRestore, setLiveRestore] = useState(false);
  const [restarted, setRestarted] = useState(false);
  const outcome = restarted ? restartOutcome(liveRestore) : null;

  const goToStep = (next: number) => {
    setRestarted(false);
    onStepIndex(next);
  };

  return (
    <div className="widget trace">
      <div className="seg" role="group" aria-label="Tool">
        {(["docker", "podman"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tool === t}
            onClick={() => {
              if (t === tool) return;
              setRestarted(false);
              onTool(t);
            }}
          >
            {t === "docker" ? "docker run" : "podman run (rootless)"}
          </button>
        ))}
      </div>
      <p className="trace-cmd">
        <code>$ {commandLine({ ...DEFAULT_SETTINGS, rootless: tool === "podman" })}</code>
      </p>

      {/* Every step of both tools sits invisibly in the same grid cell, so the box is as tall as
          the longest one and the buttons below never move when the step changes. */}
      <div className="trace-steps">
        <div className="trace-step" aria-live="polite">
          <StepText step={current} index={stepIndex} count={steps.length} />
        </div>
        {SIZER_STEPS.map(({ step, index, count }) => (
          <div
            key={`${step.actor}-${index}-${count}`}
            className="trace-step trace-sizer"
            aria-hidden="true"
          >
            <StepText step={step} index={index} count={count} />
          </div>
        ))}
      </div>

      <div className="trace-buttons">
        <ActionButton available={stepIndex > 0} onAction={() => goToStep(stepIndex - 1)}>
          Previous step
        </ActionButton>
        <ActionButton available={!isLastStep} onAction={() => goToStep(stepIndex + 1)}>
          Next step
        </ActionButton>
        <ActionButton available={stepIndex > 0} onAction={() => goToStep(0)}>
          Start over
        </ActionButton>
      </div>

      <h4 className="tree-h">Processes on the host after this step</h4>
      <pre className="tree" role="figure" aria-label="Process tree">
        {renderTree(outcome ? outcome.tree : current.tree).join("\n")}
      </pre>

      {tool === "docker" ? (
        <div className="restart">
          <h4 className="tree-h">Restart dockerd while nginx runs</h4>
          <label className="check">
            <input
              type="checkbox"
              checked={liveRestore}
              onChange={(e) => {
                setLiveRestore(e.target.checked);
                setRestarted(false);
              }}
            />{" "}
            <code>"live-restore": true</code> in <code>/etc/docker/daemon.json</code>
          </label>
          <ActionButton
            available={isLastStep}
            hintId="restart-hint"
            onAction={() => setRestarted(true)}
          >
            systemctl restart docker
          </ActionButton>
          {!isLastStep && (
            <p id="restart-hint" className="hint">
              Step to the end first, so that nginx is running.
            </p>
          )}
          {/* The status element stays in the DOM so screen readers announce its new text. */}
          <p className={outcome ? "outcome" : "outcome is-empty"} role="status">
            {outcome && (
              <>
                <strong>{outcome.survives ? "nginx keeps running." : "nginx stops."}</strong>{" "}
                {outcome.text}
              </>
            )}
          </p>
        </div>
      ) : (
        <p className="restart">
          There is no daemon to restart. The next <code>podman ps</code> reads the container's state
          from Podman's database and from crun.
        </p>
      )}
    </div>
  );
}
