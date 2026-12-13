import type { Operation } from "../domain/types";
import { sources } from "../sources";

/** A one-line source link or simplification marker shown under a view. */
export interface Note {
  tag: "Protocol" | "Simplified";
  text: string;
  link: { label: string; href: string } | null;
}

/** Links the protocol section behind a view; the lead-in says how it relates. */
export function protocolNote(label: string, href: string, leadIn = "Defined in"): Note {
  return { tag: "Protocol", text: leadIn, link: { label, href } };
}

export const ACTION_FIELDS_NOTE: Note = {
  tag: "Simplified",
  text: "The JSON shows a subset of each action's fields.",
  link: null,
};

export const DATA_SIZE_NOTE: Note = {
  tag: "Simplified",
  text: "File sizes are scaled down.",
  link: null,
};

export const DV_FORMAT_NOTE: Note = {
  tag: "Simplified",
  text: "A real deletion vector stores row positions in a compressed bitmap, not order ids. Its file is named deletion_vector_<uuid>.bin, and the log stores the UUID Z85-encoded.",
  link: { label: "Deletion vector format", href: sources.deletionVectorFormat },
};

export const CHECKPOINT_INTERVAL_NOTE: Note = {
  tag: "Simplified",
  text: "Here you write checkpoints by hand. Delta Spark writes one every 10 commits by default.",
  link: { label: "delta.checkpointInterval", href: sources.checkpointIntervalDefault },
};

export const VACUUM_RETENTION_NOTE: Note = {
  tag: "Simplified",
  text: "Retention is 0 here, so VACUUM deletes removed files at once. The default is 7 days.",
  link: { label: "VACUUM", href: sources.vacuum },
};

/** Notes for the "What just happened" card, by the operation it narrates. */
export const STEP_NOTES: Partial<Record<Operation, Note>> = {
  checkpoint: CHECKPOINT_INTERVAL_NOTE,
  vacuum: VACUUM_RETENTION_NOTE,
};
