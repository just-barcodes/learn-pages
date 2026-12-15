import type { RefObject } from "react";
import type { Action } from "../domain/reducer";
import type { DetailLevel } from "../domain/types";
import { ACCENT_VAR } from "../viewmodel/panels";
import { PITFALLS, buildDemoActions, type Pitfall, type PitfallDemo } from "../viewmodel/pitfalls";
import { ExternalLink } from "./ExternalLink";
import { Modal, ModalHeader } from "./Modal";
import { ActionButton } from "./toolbar/ActionButton";
import "./pitfalls.css";

interface Props {
  level: DetailLevel;
  dispatch: (action: Action) => void;
  onClose: () => void;
  /** The header button that opens the dialog; it gets focus back when a link opened the dialog. */
  openerRef: RefObject<HTMLButtonElement | null>;
}

/** Common mistakes with Iceberg tables. A demo button closes the dialog and runs the explorer into the pitfall. */
export function Pitfalls({ level, dispatch, onClose, openerRef }: Props) {
  const runDemo = (demo: PitfallDemo) => {
    onClose();
    buildDemoActions(level, demo).forEach(dispatch);
  };

  return (
    <Modal onClose={onClose} width={640} label="Pitfalls" fallbackFocusRef={openerRef}>
      <ModalHeader
        title="Pitfalls"
        subtitle="Common mistakes when running Iceberg tables, and what to do instead. Defaults are from the Iceberg 1.12 docs."
        onClose={onClose}
      />
      <div className="modal-body">
        {PITFALLS.map((p) => (
          <PitfallItem key={p.id} pitfall={p} onDemo={runDemo} />
        ))}
      </div>
    </Modal>
  );
}

function PitfallItem({
  pitfall,
  onDemo,
}: {
  pitfall: Pitfall;
  onDemo: (demo: PitfallDemo) => void;
}) {
  const { demo } = pitfall;
  return (
    <section className="pitfall">
      <h2 className="pitfall__title">{pitfall.title}</h2>
      <p>
        <b>Symptom:</b> {pitfall.symptom}
      </p>
      <p>
        <b>Why:</b> {pitfall.why}
      </p>
      <p>
        <b>Fix:</b> {pitfall.fix}
      </p>
      {pitfall.simplified ? (
        <p className="pitfall__note">
          <b>Simplified:</b> {pitfall.simplified}
        </p>
      ) : null}
      <p className="pitfall__note">
        <b>Sources:</b>{" "}
        {pitfall.links.map((s, i) => (
          <span key={s.href + s.label}>
            {i > 0 ? ", " : null}
            <ExternalLink href={s.href}>{s.label}</ExternalLink>
          </span>
        ))}
      </p>
      {demo ? (
        <div className="pitfall__demo">
          <ActionButton
            accent={ACCENT_VAR[demo.op]}
            title={demo.title}
            desc={demo.desc}
            onClick={() => onDemo(demo)}
          />
        </div>
      ) : null}
    </section>
  );
}
