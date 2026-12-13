// The introduction's attack as a sequence diagram: step through the requests, then try another policy.

import { Fragment, useState } from "react";
import type { Outcome } from "../csp/page";
import { ATTACK_POLICIES, LANE_NAMES, stepsFor } from "../csp/attack";
import type { AttackPolicy, Step } from "../csp/attack";
import "./sequence.css";

// "Runs" instead of the playground's "Allowed": every step with a verdict runs a script.
const OUTCOME_TEXT: Record<Outcome, string> = {
  allowed: "Runs",
  blocked: "Blocked",
  reported: "Reported",
};

/**
 * Each lane spans two grid columns, so lane i runs from grid line laneStart(i) to laneEnd(i)
 * and its lifeline is grid line laneCentre(i). sequence.css draws the grid and lifelines for
 * LANE_NAMES.length * COLUMNS_PER_LANE columns.
 */
const COLUMNS_PER_LANE = 2;
const laneStart = (lane: number) => COLUMNS_PER_LANE * lane + 1;
const laneCentre = (lane: number) => laneStart(lane) + COLUMNS_PER_LANE / 2;
const laneEnd = (lane: number) => laneStart(lane) + COLUMNS_PER_LANE;
/** A step inside one lane draws a loop and its label across this many columns. */
const SELF_STEP_SPAN = 3;
/** Row 1 holds the lane names; step i goes in row i + STEP_ROW_OFFSET. */
const STEP_ROW_OFFSET = 2;

const DEFAULT_POLICY = ATTACK_POLICIES[0];

type StepState = "current" | "past" | "future";
function stepState(index: number, activeIndex: number): StepState {
  if (index === activeIndex) return "current";
  return index < activeIndex ? "past" : "future";
}

export function AttackSequence() {
  const [policy, setPolicy] = useState<AttackPolicy>(DEFAULT_POLICY);
  const steps = stepsFor(policy);
  const [requestedIndex, setRequestedIndex] = useState(0);
  // A policy with fewer steps keeps the reader on its last one.
  const activeIndex = Math.min(requestedIndex, steps.length - 1);
  const step = steps[activeIndex];
  const isFirst = activeIndex === 0;
  const isLast = activeIndex === steps.length - 1;

  return (
    <figure className="seq" aria-label="One injected script, step by step">
      <span className="seq__tag" aria-hidden="true">
        Interactive diagram
      </span>
      {/* aria-disabled, not disabled, so focus stays on the button at either end. */}
      <div className="seq__controls">
        <button
          type="button"
          className="chip seq__nav"
          aria-disabled={isFirst}
          onClick={() => !isFirst && setRequestedIndex(activeIndex - 1)}
        >
          ← Back
        </button>
        <span className="seq__count">
          Step {activeIndex + 1} of {steps.length}
        </span>
        <button
          type="button"
          className="chip seq__nav seq__nav--next"
          aria-disabled={isLast}
          onClick={() => !isLast && setRequestedIndex(activeIndex + 1)}
        >
          Next →
        </button>
      </div>
      <div className="seq__frame" role="region" aria-label="Sequence diagram" tabIndex={0}>
        <div className="seq__grid">
          {LANE_NAMES.map((name, lane) => (
            <div
              key={name}
              className="seq__lane"
              style={{ gridColumn: `${laneStart(lane)} / ${laneEnd(lane)}` }}
            >
              <LaneName name={name} />
            </div>
          ))}
          {steps.map((s, i) => (
            <SeqArrow
              key={`${policy.id}-${i}`}
              step={s}
              row={i + STEP_ROW_OFFSET}
              stepNumber={i + 1}
              state={stepState(i, activeIndex)}
              onSelect={() => setRequestedIndex(i)}
            />
          ))}
        </div>
      </div>
      <div className="seq__detail" aria-live="polite" aria-atomic="true">
        <p>
          <strong>
            {activeIndex + 1}. {step.label}
          </strong>{" "}
          {step.outcome && (
            <span className={`verdict verdict--${step.outcome}`}>{OUTCOME_TEXT[step.outcome]}</span>
          )}
        </p>
        <pre className="code code--small">{step.detail}</pre>
      </div>
      <PolicyPicker selected={policy} onPick={setPolicy} />
    </figure>
  );
}

function PolicyPicker({
  selected,
  onPick,
}: {
  selected: AttackPolicy;
  onPick: (policy: AttackPolicy) => void;
}) {
  return (
    <div className="seq__policies" role="group" aria-label="Policy">
      <span className="seq__caption" aria-hidden="true">
        Compare policies
      </span>
      {ATTACK_POLICIES.map((option) => (
        <button
          key={option.id}
          type="button"
          className="chip chip--mono"
          aria-pressed={option.id === selected.id}
          onClick={() => onPick(option)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A host name with a line break allowed after each dot, so narrow lanes wrap there. */
function LaneName({ name }: { name: string }) {
  return name.split(".").map((part, i) => (
    <Fragment key={part}>
      {i > 0 && (
        <>
          .<wbr />
        </>
      )}
      {part}
    </Fragment>
  ));
}

function SeqArrow({
  step,
  row,
  stepNumber,
  state,
  onSelect,
}: {
  step: Step;
  row: number;
  stepNumber: number;
  state: StepState;
  onSelect: () => void;
}) {
  const isSelfStep = step.from === step.to;
  const left = laneCentre(Math.min(step.from, step.to));
  const right = isSelfStep ? left + SELF_STEP_SPAN : laneCentre(Math.max(step.from, step.to));
  const direction = isSelfStep ? "self" : step.from < step.to ? "right" : "left";
  const kind = step.isReport ? "report" : (step.outcome ?? "");
  const where = isSelfStep
    ? `in ${LANE_NAMES[step.from]}`
    : `from ${LANE_NAMES[step.from]} to ${LANE_NAMES[step.to]}`;
  const verdict = step.outcome ? `, ${OUTCOME_TEXT[step.outcome].toLowerCase()}` : "";
  return (
    <button
      type="button"
      className={`seq__arrow seq__arrow--${direction} seq__arrow--${state} ${
        kind ? `seq__arrow--${kind}` : ""
      }`}
      style={{ gridRow: row, gridColumn: `${left} / ${right}` }}
      aria-current={state === "current" ? "step" : undefined}
      aria-label={`${stepNumber}. ${step.label}, ${where}${verdict}`}
      onClick={onSelect}
    >
      <span className="seq__label">
        {stepNumber}. {step.label}
      </span>
    </button>
  );
}
