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

/** Common mistakes when running Iceberg tables, each tied to what the explorer shows. */
export const PITFALLS: Pitfall[] = [
  {
    id: "small-files",
    title: "Many small files slow down the queries that read them",
    symptom:
      "Frequent small writes, such as those of a streaming job, leave many small data files.",
    why: "Each data file is one more manifest entry to plan and one more file to open at read time.",
    fix: "Compact on a schedule with rewrite_data_files. It combines small files into files near the target size.",
    simplified: "The explorer compacts all live rows into one file, whatever their size.",
    links: [
      { label: "Spec: manifests", href: sources.manifests },
      { label: "Spec: scan planning", href: sources.scanPlanning },
      { label: "Compact data files", href: sources.compactDataFiles },
      { label: "rewrite_data_files", href: sources.sparkProcedureRewriteDataFiles },
    ],
    demo: {
      title: "Append twice, then compact",
      desc: "small files → one",
      op: "compaction",
      minLevel: "medium",
      actions: [{ type: "append" }, { type: "append" }, { type: "compact" }],
    },
  },
  {
    id: "expire",
    title: "Compaction and deletes do not free storage",
    symptom:
      "After a compaction or a delete, the old files stay on disk and storage keeps growing.",
    why: "Older snapshots still reference those files for time travel. A data file is deleted only when no remaining snapshot references it.",
    fix: "Run expire_snapshots regularly. The Spark procedure removes snapshots older than 5 days by default and keeps at least 1. Time travel to an expired snapshot is no longer possible. Old metadata.json files also stay unless write.metadata.delete-after-commit.enabled is true; orphan file cleanup removes the ones no longer tracked.",
    simplified: "The explorer expires every snapshot except the current one.",
    links: [
      { label: "Expire snapshots", href: sources.expireSnapshots },
      { label: "expire_snapshots", href: sources.sparkProcedureExpireSnapshots },
      { label: "Remove old metadata files", href: sources.removeOldMetadata },
    ],
    demo: {
      title: "Append, compact, then expire",
      desc: "old files removed",
      op: "expire",
      minLevel: "medium",
      actions: [{ type: "append" }, { type: "compact" }, { type: "expire" }],
    },
  },
  {
    id: "orphans",
    title: "Failed writes leave files that expiry may not remove",
    symptom: "A failed or killed write job can leave files that table metadata does not reference.",
    why: "Snapshot expiry deletes files that expired snapshots referenced. A file that no metadata references is not part of that, so expiry may not find it.",
    fix: "Run remove_orphan_files now and then. Keep its older_than (default 3 days) longer than your longest write: the files of a write that is still running look orphaned, and deleting them can corrupt the table.",
    simplified: "Writes in the explorer never fail, so it has no orphan files.",
    links: [
      { label: "Expire snapshots", href: sources.expireSnapshots },
      { label: "Delete orphan files", href: sources.deleteOrphanFiles },
      { label: "remove_orphan_files", href: sources.sparkProcedureRemoveOrphanFiles },
    ],
    demo: null,
  },
  {
    id: "merge-on-read",
    title: "Merge-on-read makes reads pay for deletes",
    symptom:
      "With write.delete.mode set to merge-on-read, deletes commit fast, but queries slow down as delete files pile up.",
    why: "A delete writes a delete file instead of rewriting data. Every scan must apply the matching delete files to the data files, until compaction rewrites the data.",
    fix: "Compact tables that take many deletes. rewrite_data_files rewrites data files with many deletes (delete-ratio-threshold, default 0.3), and rewrite_position_delete_files merges small delete files. The default mode, copy-on-write, rewrites the data files at delete time instead.",
    simplified:
      "The explorer models merge-on-read deletes only; copy-on-write is described here, not simulated. It shows the delete file, not the slower scan.",
    links: [
      { label: "Spec: scan planning", href: sources.scanPlanning },
      { label: "write.delete.mode", href: sources.writeProperties },
      { label: "rewrite_data_files", href: sources.sparkProcedureRewriteDataFiles },
      { label: "Rewrite position delete files", href: sources.rewritePositionDeletes },
    ],
    demo: {
      title: "Append, then delete rows",
      desc: "random rows → a delete file",
      op: "delete",
      minLevel: "simple",
      actions: [
        { type: "append" },
        { type: "openDelete" },
        { type: "randomPick" },
        { type: "confirmDelete" },
      ],
    },
  },
  {
    id: "partition-evolution",
    title: "Partition evolution does not rewrite old data",
    symptom:
      "After a partition spec change, old files keep their old layout, so filters may prune them less well than new files.",
    why: "Evolution changes only the metadata. Old files keep the spec they were written with. A scan projects the filter onto each spec separately, so old files prune only as far as their own spec allows.",
    fix: "Check what the old spec can prune. After month(order_date) becomes day(order_date), a filter on one day still prunes old files, but only to the month. A filter on a column the old spec does not partition by prunes old files only by column stats. If that matters, rewrite the old files with rewrite_data_files and rewrite-all set to true. It writes the current spec, but by default it skips files that meet none of its size or delete thresholds.",
    simplified:
      "The explorer's query prunes files by column min and max only, not by partition, so the demo shows the two layouts but not the pruning.",
    links: [
      { label: "Partition evolution", href: sources.partitionEvolutionDocs },
      { label: "Spec: partition evolution", href: sources.partitionEvolution },
      { label: "Spec: scan planning", href: sources.scanPlanning },
      { label: "rewrite_data_files", href: sources.sparkProcedureRewriteDataFiles },
    ],
    demo: {
      title: "Append, evolve the spec, append",
      desc: "two layouts side by side",
      op: "evolve",
      minLevel: "advanced",
      actions: [{ type: "append" }, { type: "evolve" }, { type: "append" }],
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
