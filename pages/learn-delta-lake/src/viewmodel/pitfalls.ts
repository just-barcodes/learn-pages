import { atLeast } from "../domain/levels";
import type { Action } from "../domain/reducer";
import type { DetailLevel, Operation } from "../domain/types";
import { sources } from "../sources";

/** Runs the explorer into the state that shows a pitfall. */
export interface PitfallDemo {
  title: string;
  desc: string;
  /** The operation the demo shows; its accent colours the button. */
  op: Operation;
  /** Lowest detail level at which the result is visible; a lower level is raised to it. */
  minLevel: DetailLevel;
  /** Each demo first does what makes its last step apply to any table, not only the initial one. */
  actions: Action[];
}

export interface Pitfall {
  id: string;
  title: string;
  symptom: string;
  why: string;
  fix: string;
  simplified: string | null;
  links: { label: string; href: string }[];
  demo: PitfallDemo | null;
}

/** A copy-on-write DELETE of a few random rows; appends first so there are rows to delete. */
const COW_DELETE: Action[] = [
  { type: "append" },
  { type: "setDeleteMode", mode: "cow" },
  { type: "openDelete" },
  { type: "randomPick" },
  { type: "confirmDelete" },
];

/** Common mistakes when running Delta tables, each tied to what the explorer shows. */
export const PITFALLS: Pitfall[] = [
  {
    id: "vacuum-time-travel",
    title: "VACUUM ends time travel to older versions",
    symptom:
      "After VACUUM, reading a version from before the retention window fails, although the log still lists it.",
    why: "DELETE, UPDATE and OPTIMIZE never delete a file. They tombstone the files they replace with remove actions, and older versions still read those files. VACUUM physically deletes tombstoned files older than delta.deletedFileRetentionDuration (default 7 days), so the versions that need them can no longer be read.",
    fix: "Set delta.deletedFileRetentionDuration to at least the longest time travel you need. Keep it above your longest job and the longest pause of any stream that reads the table. Do not turn off spark.databricks.delta.retentionDurationCheck.enabled to vacuum with a shorter interval. A running reader or writer can lose its files, and the table can be corrupted.",
    simplified:
      "Retention is 0 here, so VACUUM deletes every tombstoned file at once. An old version then simply draws without its deleted files; a real read of that version fails.",
    links: [
      { label: "VACUUM", href: sources.vacuum },
      { label: "Data retention", href: sources.dataRetention },
      { label: "Protocol: add and remove", href: sources.addAndRemoveFile },
    ],
    demo: {
      title: "Delete rows, then vacuum",
      desc: "tombstoned files deleted",
      op: "vacuum",
      minLevel: "medium",
      actions: [...COW_DELETE, { type: "vacuum" }],
    },
  },
  {
    id: "retention",
    title: "The log and the data files have separate retention",
    symptom:
      "With the defaults, time travel past 30 days fails even if VACUUM never ran. After VACUUM, it fails past 7 days, although the log still has those versions.",
    why: "To read a version, Delta needs both its log entries and its data files. Log entries are cleaned up when a checkpoint is written, once older than delta.logRetentionDuration (default 30 days). Data files go only with VACUUM, after delta.deletedFileRetentionDuration (default 7 days). If VACUUM runs regularly, the shorter of the two limits how far back you can read.",
    fix: "To keep N days of time travel, set both properties to at least N days. Raising deletedFileRetentionDuration keeps more removed files on disk, so storage costs go up.",
    simplified:
      "The explorer never cleans up the log, and its VACUUM has no retention, so only the data-file side shows here.",
    links: [
      { label: "Data retention", href: sources.dataRetention },
      { label: "Table properties", href: sources.tableProperties },
      { label: "Protocol: checkpoints", href: sources.checkpoints },
    ],
    demo: null,
  },
  {
    id: "small-files",
    title: "Many small files slow down reads",
    symptom:
      "Frequent small writes, such as those of a streaming job, leave many small files, and queries slow down.",
    why: "Every write adds new files and one add action per file to the log. A reader must replay those actions and open each file it cannot skip.",
    fix: "Run OPTIMIZE on a schedule to bin-pack small files into larger ones. Or turn on auto compaction (delta.autoOptimize.autoCompact, Delta Lake 3.1 and later). It compacts a partition after a write once the partition holds enough small files. The old files stay on disk until VACUUM.",
    simplified: "The explorer packs each partition into one file, whatever its size.",
    links: [
      { label: "Compaction", href: sources.compaction },
      { label: "Auto compaction", href: sources.autoCompaction },
      { label: "Protocol: add and remove", href: sources.addAndRemoveFile },
    ],
    demo: {
      title: "Append four times, then optimize",
      desc: "small files → one per partition",
      op: "optimize",
      minLevel: "medium",
      // Appends cycle through three partitions, so four of them put two files in at least one.
      actions: [
        { type: "append" },
        { type: "append" },
        { type: "append" },
        { type: "append" },
        { type: "optimize" },
      ],
    },
  },
  {
    id: "copy-on-write",
    title: "A small DELETE rewrites whole files",
    symptom: "Deleting or updating a few rows takes long and writes far more data than it changes.",
    why: "By default Delta uses copy-on-write: every file that holds a changed row is copied without that row, and the original is tombstoned. Deleting one row in a 1 GB file rewrites the whole file.",
    fix: "For tables with frequent small deletes or updates, turn on deletion vectors (delta.enableDeletionVectors). A DELETE then writes a small file that marks the removed rows, and readers skip them. This shifts cost to reads until the files are rewritten. REORG TABLE ... APPLY (PURGE) rewrites every file that has a deletion vector. OPTIMIZE applies them only to files it compacts anyway. Turning deletion vectors on upgrades the table protocol, so older readers can no longer read the table.",
    simplified:
      "The explorer's files hold a few rows each, so the demo shows which files get rewritten, not how long it takes. The Advanced level has a toggle to delete with deletion vectors instead.",
    links: [
      { label: "Deletion vectors", href: sources.deletionVectorsDocs },
      { label: "Enable deletion vectors", href: sources.enableDeletionVectors },
      { label: "Apply deletion vectors", href: sources.applyDeletionVectors },
      { label: "Protocol: deletion vectors", href: sources.deletionVectors },
    ],
    demo: {
      title: "Delete rows with copy-on-write",
      desc: "whole files rewritten",
      op: "delete",
      minLevel: "simple",
      actions: COW_DELETE,
    },
  },
];

/** The actions a demo dispatches: raise the detail level if it is too low, then the demo's own steps. */
export function buildDemoActions(level: DetailLevel, demo: PitfallDemo): Action[] {
  const raise: Action[] = atLeast(level, demo.minLevel)
    ? []
    : [{ type: "setLevel", level: demo.minLevel }];
  return [...raise, ...demo.actions];
}
