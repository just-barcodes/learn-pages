import { snapNum, tsMs } from "../domain/ids";
import {
  getSnap,
  liveRecordsTagged,
  liveRows,
  metaVForSnap,
  referencedFiles,
  type TaggedRecord,
} from "../domain/selectors";
import { fieldInSchema, SCHEMA_DEFS, type SchemaField } from "../domain/schemas";
import { SPEC_DEFS, TABLE_FORMAT_VERSION, TABLE_UUID } from "../domain/specs";
import type { DataFile, DataFileBounds, NodeKind, TableState } from "../domain/types";
import { sources } from "../sources";

type Align = "left" | "right";

export interface GridCell {
  value: string;
  align: Align;
  mono: boolean;
}
export interface GridColumn {
  label: string;
  align: Align;
}
export interface GridRow {
  deleted: boolean;
  cells: GridCell[];
}

export interface ManifestEntry {
  status: string;
  statusVariant: "added" | "existing" | "deleted";
  content: string;
  contentVariant: "data" | "deletes";
  path: string;
  partition: string;
  rows: string;
  size: string;
  extra: string;
  /** Per-column min/max recorded for this file, or null for delete files. */
  bounds: string | null;
}

export interface Fact {
  k: string;
  v: string | number;
}
export interface JumpLink {
  label: string;
  kind: NodeKind;
  id: string | null;
}
export interface Summary {
  facts: Fact[];
  links: JumpLink[];
}

/** A one-line note under the inspector body: the spec section, a simplification, or a v3 change. */
export interface Note {
  tag: "Table spec" | "Simplified" | "In v3";
  text: string;
  link: { label: string; href: string } | null;
}

interface Base {
  open: true;
  pillKind: NodeKind;
  pill: string;
  title: string;
  subtitle: string;
  notes: Note[];
}

/** A link to the spec section behind the inspected view; the lead-in says how it relates. */
function tableSpecNote(label: string, href: string, leadIn = "Defined in"): Note {
  return { tag: "Table spec", text: leadIn, link: { label, href } };
}

/** Manifests are Avro files; the inspector shows a decoded subset of them. */
const MANIFEST_AVRO_NOTE: Note = {
  tag: "Simplified",
  text: "Decoded from Avro, with a subset of the fields.",
  link: null,
};

/** The raw snapshot JSON (advanced) mixes manifest-list fields with the table metadata's snapshot entry. */
const MANIFEST_LIST_RAW_JSON_NOTE: Note = {
  tag: "Simplified",
  text: "Decoded from Avro. Only the manifests come from the manifest list, with a subset of its fields. The snapshot fields around them are a simplified view of the snapshot entry in the table metadata.",
  link: null,
};

/** Below advanced, the snapshot view shows only facts from the table metadata's snapshot entry. */
const MANIFEST_LIST_SNAPSHOT_FACTS_NOTE: Note = {
  tag: "Simplified",
  text: "The manifest list is an Avro file. The facts shown here come from the snapshot entry in the table metadata.",
  link: null,
};

const METADATA_SUBSET_NOTE: Note = {
  tag: "Simplified",
  text: "Shows a subset of the table metadata fields, such as the schemas, partition specs and snapshots.",
  link: null,
};

const DATA_SIZE_NOTE: Note = {
  tag: "Simplified",
  text: "Data file sizes are scaled down. Iceberg's default target for a data file is 512 MB.",
  link: { label: "write.target-file-size-bytes", href: sources.writeProperties },
};

const DELETE_SIZE_NOTE: Note = {
  tag: "Simplified",
  text: "File sizes are scaled down.",
  link: null,
};

/** The explorer's position delete file leaves out the spec's optional row column. */
const DELETE_COLUMNS_NOTE: Note = {
  tag: "Simplified",
  text: "The file has file_path and pos columns. The spec also allows an optional row column with the deleted values.",
  link: null,
};

/** The raw delete-file JSON (advanced) adds fields that are not columns of the file. */
const DELETE_JSON_NOTE: Note = {
  tag: "Simplified",
  text: "In the JSON, content and record-count come from the file's manifest entry. referenced-data-files lists the data files its rows point to; the spec's manifest entry has an optional referenced_data_file for when they all point to one data file.",
  link: null,
};

const DELETION_VECTORS_NOTE: Note = {
  tag: "In v3",
  text: "v3 forbids new position delete files, and deletion vectors replace them.",
  link: { label: "Deletion vectors", href: sources.deletionVectors },
};

export type InspectorModel =
  | { open: false }
  | (Base & {
      view: "grid";
      caption: string;
      cols: GridColumn[];
      rows: GridRow[];
      stats: string | null;
    })
  | (Base & { view: "entries"; caption: string; entries: ManifestEntry[]; summary: Summary | null })
  | (Base & {
      view: "json";
      caption: string;
      jsonText: string;
      summary: Summary | null;
      deletedList: string | null;
      /** Whether to show the raw JSON block (advanced only). */
      showRaw: boolean;
    });

/** Grid header columns for a schema version's fields, in order. */
function gridCols(fields: SchemaField[]): GridColumn[] {
  return fields.map((f) => ({ label: f.name, align: f.align }));
}

/**
 * Project one record through the active schema. A field the record's source file
 * predates (added in a later schema) reads back as "null" — Iceberg resolves files
 * against the current schema by stable field id, backfilling absent columns.
 */
function projectCells(rec: TaggedRecord, fields: SchemaField[]): GridCell[] {
  return fields.map((f) => ({
    value: fieldInSchema(f.id, rec.schemaId) ? String(rec.rec[f.key]) : "null",
    align: f.align,
    mono: f.mono,
  }));
}

/** Render stored per-column bounds using the app's "col min X max Y" convention. */
function formatBounds(b: DataFileBounds): string {
  return (
    "order_id min " +
    b.lower.order_id +
    " max " +
    b.upper.order_id +
    " · amount min " +
    b.lower.amount +
    " max " +
    b.upper.amount +
    " · order_date min " +
    b.lower.order_date +
    " max " +
    b.upper.order_date
  );
}

/** Sort tagged records by id, project them through `fields`, and mark deleted rows. */
function gridRows(
  records: TaggedRecord[],
  deletedSet: Set<number> | null,
  fields: SchemaField[],
): GridRow[] {
  return records
    .slice()
    .sort((a, b) => a.rec.order_id - b.rec.order_id)
    .map((r) => ({
      deleted: !!(deletedSet && deletedSet.has(r.rec.order_id)),
      cells: projectCells(r, fields),
    }));
}

/** Build the inspector modal's contents for whatever node is being inspected. */
export function buildInspector(state: TableState): InspectorModel {
  if (!state.inspect) return { open: false };
  const { kind, id } = state.inspect;
  // Advanced-only detail: column min/max stats (pruning) and the raw metadata /
  // Avro / delete-file JSON. Lower levels get the conceptual summary instead.
  const advanced = state.level === "advanced";
  const simple = state.level === "simple";
  // Grids project through the table's current schema (schema-on-read).
  const fields = SCHEMA_DEFS[state.schemaId].fields;
  const cols = gridCols(fields);

  if (kind === "table") {
    const { live, deleted } = liveRecordsTagged(state, state.selected);
    const all = [...live, ...deleted];
    const dset = new Set(deleted.map((r) => r.rec.order_id));
    const dfCount = referencedFiles(state, getSnap(state, state.selected)).dfs.size;
    return {
      open: true,
      pillKind: "snapshot",
      pill: "TABLE",
      title: "orders",
      subtitle: "materialized table @ " + state.selected,
      notes: [
        tableSpecNote(
          "Scan planning",
          sources.scanPlanning,
          "How a reader picks live data files and applies deletes:",
        ),
      ],
      view: "grid",
      cols,
      rows: gridRows(all, dset, fields),
      caption: deleted.length
        ? live.length +
          " live rows. " +
          deleted.length +
          " row(s) are hidden by merge-on-read delete files (shown struck through); this reconciliation happens at read time."
        : live.length + " live rows, materialized from " + dfCount + " data file(s).",
      stats: null,
    };
  }

  if (kind === "meta") {
    const meta = state.metas.find((m) => "v" + m.v === id);
    if (!meta) {
      return {
        open: true,
        pillKind: "meta",
        pill: "JSON",
        title: id + ".metadata.json",
        subtitle: "expired",
        notes: [tableSpecNote("Table metadata", sources.tableMetadata)],
        view: "json",
        caption: "",
        jsonText: "// this metadata version was removed when snapshots expired",
        summary: null,
        deletedList: null,
        showRaw: advanced,
      };
    }
    const uptoSeq = meta.snapshot ? (getSnap(state, meta.snapshot)?.seq ?? 0) : 0;
    const snaps = state.snapshots
      .filter((s) => s.seq <= uptoSeq)
      .map((s) => {
        const rf = referencedFiles(state, s);
        return {
          "snapshot-id": snapNum(s.seq),
          "parent-snapshot-id": s.parent ? snapNum(getSnap(state, s.parent)?.seq ?? 0) : null,
          "sequence-number": s.seq,
          "timestamp-ms": tsMs(s.seq),
          summary: {
            operation: s.op,
            "total-data-files": rf.dfs.size,
            "total-delete-files": rf.xfs.size,
            "total-records": liveRows(state, s.id),
          },
          "manifest-list":
            "s3://warehouse/db/orders/metadata/snap-" +
            snapNum(s.seq) +
            "-1-" +
            TABLE_UUID +
            ".avro",
          "schema-id": s.schemaId,
        };
      });
    const obj = {
      "format-version": TABLE_FORMAT_VERSION,
      "table-uuid": TABLE_UUID,
      location: "s3://warehouse/db/orders",
      "last-updated-ms": tsMs(uptoSeq),
      "last-column-id": SCHEMA_DEFS[meta.schemaId].lastColumnId,
      "current-schema-id": meta.schemaId,
      schemas: SCHEMA_DEFS.slice(0, meta.schemaId + 1).map((def, sid) => ({
        type: "struct",
        "schema-id": sid,
        fields: def.fields.map((f) => ({
          id: f.id,
          name: f.name,
          required: f.required,
          type: f.type,
        })),
      })),
      "default-spec-id": meta.specId || 0,
      "partition-specs": state.specs.map((idx) => {
        const d = SPEC_DEFS[idx];
        return {
          "spec-id": idx,
          fields: [
            { name: d.field, transform: d.transform, "source-id": d.srcId, "field-id": 1000 + idx },
          ],
        };
      }),
      "current-snapshot-id": meta.snapshot
        ? snapNum(getSnap(state, meta.snapshot)?.seq ?? 0)
        : null,
      snapshots: snaps,
      "snapshot-log": snaps.map((s) => ({
        "snapshot-id": s["snapshot-id"],
        "timestamp-ms": s["timestamp-ms"],
      })),
    };
    return {
      open: true,
      pillKind: "meta",
      pill: "JSON",
      title: "v" + meta.v + ".metadata.json",
      subtitle: "root table metadata: schema, partition spec, snapshot list",
      notes: [tableSpecNote("Table metadata", sources.tableMetadata), METADATA_SUBSET_NOTE],
      view: "json",
      caption:
        "This single JSON file is the entry point for the table. The catalog just stores a pointer to the latest version.",
      jsonText: JSON.stringify(obj, null, 2),
      summary: {
        facts: [
          { k: "format", v: "v" + TABLE_FORMAT_VERSION },
          { k: "schema", v: "v" + meta.schemaId },
          { k: "columns", v: SCHEMA_DEFS[meta.schemaId].fields.length },
          { k: "spec", v: SPEC_DEFS[meta.specId || 0].label },
          { k: "snapshots", v: snaps.length },
          { k: "current", v: meta.snapshot ?? "none" },
        ],
        links: [
          ...(meta.snapshot
            ? [
                {
                  label: "current → " + meta.snapshot,
                  kind: "snapshot" as const,
                  id: meta.snapshot,
                },
              ]
            : []),
          { label: "orders table", kind: "table", id: null },
        ],
      },
      deletedList: null,
      showRaw: advanced,
    };
  }

  if (kind === "snapshot") {
    const s = getSnap(state, id);
    if (!s) return { open: false };
    const rf = referencedFiles(state, s);
    const manifests = s.manifests
      .map((mid) => {
        const m = state.manifests[mid];
        if (!m) return null;
        return {
          "manifest-path": m.id + "-" + TABLE_UUID + ".avro",
          content: m.kind === "delete" ? "DELETES" : "DATA",
          "sequence-number": m.seq,
          "added-snapshot-id": snapNum(m.seq),
          "added-files-count": m.files.length,
        };
      })
      .filter(Boolean);
    const obj = {
      "snapshot-id": snapNum(s.seq),
      "parent-snapshot-id": s.parent ? snapNum(getSnap(state, s.parent)?.seq ?? 0) : null,
      "sequence-number": s.seq,
      "timestamp-ms": tsMs(s.seq),
      operation: s.op,
      summary: {
        operation: s.op,
        "total-data-files": rf.dfs.size,
        "total-delete-files": rf.xfs.size,
        "total-records": liveRows(state, s.id),
        "changed-partition-count": 1,
      },
      manifests,
    };
    const metaV = metaVForSnap(state, s.id);
    return {
      open: true,
      pillKind: "snapshot",
      pill: "AVRO",
      title: "manifest-list-" + s.id + ".avro",
      subtitle: "snapshot " + s.id + " · " + s.op,
      notes: [
        tableSpecNote("Manifest lists", sources.manifestLists),
        advanced ? MANIFEST_LIST_RAW_JSON_NOTE : MANIFEST_LIST_SNAPSHOT_FACTS_NOTE,
      ],
      view: "json",
      caption:
        "A snapshot’s manifest list enumerates the manifests that make up the table at this commit (decoded from Avro to JSON here).",
      jsonText: JSON.stringify(obj, null, 2),
      summary: {
        facts: [
          { k: "operation", v: s.op },
          { k: "sequence", v: s.seq },
          { k: "data files", v: rf.dfs.size },
          { k: "delete files", v: rf.xfs.size },
          { k: "live rows", v: liveRows(state, s.id) },
        ],
        // Simple hides the metadata/manifest layers, so drop the jump-to links here.
        links: simple
          ? []
          : [
              ...s.manifests.map((mid): JumpLink => {
                const m = state.manifests[mid];
                return {
                  label: mid + ".avro",
                  kind: m && m.kind === "delete" ? "delete" : "manifest",
                  id: mid,
                };
              }),
              ...(s.parent
                ? [{ label: "parent " + s.parent, kind: "snapshot" as const, id: s.parent }]
                : []),
              ...(metaV != null
                ? [
                    {
                      label: "v" + metaV + ".metadata.json",
                      kind: "meta" as const,
                      id: "v" + metaV,
                    },
                  ]
                : []),
            ],
      },
      deletedList: null,
      showRaw: advanced,
    };
  }

  if (kind === "manifest") {
    const m = id ? state.manifests[id] : undefined;
    if (!m) return { open: false };
    const entries = m.files
      .map((f): ManifestEntry | null => {
        if (m.kind === "delete") {
          const df = state.deleteFiles[f];
          if (!df) return null;
          return {
            status: "ADDED",
            statusVariant: "added",
            content: "DELETES",
            contentVariant: "deletes",
            path: f + ".parquet",
            partition: "part=n/a",
            rows: df.deletedIds.length + " deletes",
            size: df.size + " MB",
            extra: "→ " + df.targets.join(", "),
            bounds: null,
          };
        }
        const dd = state.dataFiles[f];
        if (!dd) return null;
        const status = dd.born === m.seq ? "ADDED" : "EXISTING";
        return {
          status,
          statusVariant: status === "ADDED" ? "added" : "existing",
          content: "DATA",
          contentVariant: "data",
          path: f + ".parquet",
          partition: "part=" + dd.partition,
          rows: dd.records.length + " rows",
          size: dd.size + " MB",
          extra: "",
          bounds: advanced ? formatBounds(dd.bounds) : null,
        };
      })
      .filter((e): e is ManifestEntry => e !== null);

    // The snapshot that first wrote this manifest shares its sequence number.
    const addedSnap = state.snapshots.find((s) => s.seq === m.seq) ?? null;
    const facts: Fact[] = [];
    const links: JumpLink[] = [];
    if (m.kind === "delete") {
      const dfs = m.files
        .map((f) => state.deleteFiles[f])
        .filter((f): f is NonNullable<typeof f> => !!f);
      const deletes = dfs.reduce((a, f) => a + f.deletedIds.length, 0);
      const size = dfs.reduce((a, f) => a + f.size, 0);
      const targets = [...new Set(dfs.flatMap((f) => f.targets))];
      facts.push(
        { k: "content", v: "DELETES" },
        { k: "sequence", v: m.seq },
        { k: "delete files", v: m.files.length },
        { k: "rows removed", v: deletes },
        { k: "targets", v: targets.length },
        { k: "size", v: size + " MB" },
      );
    } else {
      const dfs = m.files.map((f) => state.dataFiles[f]).filter((f): f is DataFile => !!f);
      const specId = dfs.length ? dfs[0].specId : state.specId || 0;
      const added = dfs.filter((f) => f.born === m.seq).length;
      const rows = dfs.reduce((a, f) => a + f.records.length, 0);
      const size = dfs.reduce((a, f) => a + f.size, 0);
      const partitions = [...new Set(dfs.map((f) => f.partition))];
      facts.push(
        { k: "content", v: "DATA" },
        { k: "spec", v: SPEC_DEFS[specId].label },
        { k: "sequence", v: m.seq },
        { k: "data files", v: m.files.length },
        { k: "added / existing", v: added + " / " + (m.files.length - added) },
        { k: "records", v: rows },
        { k: "partitions", v: partitions.length },
        { k: "size", v: size + " MB" },
      );
    }
    if (addedSnap) {
      links.push({ label: "added in " + addedSnap.id, kind: "snapshot", id: addedSnap.id });
    }
    m.files.forEach((f) => {
      links.push({ label: f + ".parquet", kind: m.kind === "delete" ? "delete" : "data", id: f });
    });

    return {
      open: true,
      pillKind: m.kind === "delete" ? "delete" : "manifest",
      pill: "AVRO",
      title: m.id + ".avro",
      subtitle:
        (m.kind === "delete" ? "delete manifest" : "data manifest") +
        " · " +
        entries.length +
        " entr" +
        (entries.length === 1 ? "y" : "ies"),
      notes: [
        tableSpecNote("Manifests", sources.manifests),
        MANIFEST_AVRO_NOTE,
        m.kind === "delete" ? DELETE_SIZE_NOTE : DATA_SIZE_NOTE,
      ],
      view: "entries",
      caption:
        "A manifest tracks a set of data (or delete) files, each tagged with a status and partition/stats used to prune reads.",
      summary: { facts, links },
      entries,
    };
  }

  if (kind === "data") {
    const f = id ? state.dataFiles[id] : undefined;
    if (!f) return { open: false };
    const tagged = f.records.map((r) => ({ rec: r, schemaId: f.schemaId }));
    const olderSchema = f.schemaId < state.schemaId;
    return {
      open: true,
      pillKind: "data",
      pill: "PARQUET",
      title: f.id + ".parquet",
      subtitle:
        f.records.length +
        " rows · " +
        f.size +
        " MB · part=" +
        f.partition +
        " · " +
        SPEC_DEFS[f.specId || 0].label +
        " · schema-v" +
        f.schemaId +
        (f.compacted ? " · compacted" : ""),
      notes: [
        olderSchema
          ? tableSpecNote(
              "Column projection",
              sources.columnProjection,
              "How readers resolve older files:",
            )
          : tableSpecNote(
              "Row-level deletes in v2",
              sources.v2RowLevelDeletes,
              "Why deletes live in separate files:",
            ),
        DATA_SIZE_NOTE,
      ],
      view: "grid",
      cols,
      rows: gridRows(tagged, null, fields),
      caption: olderSchema
        ? "This file was written under schema-v" +
          f.schemaId +
          ", before the table's current schema. It is never rewritten: readers resolve it by field id, so columns added since read back as null and a rename just relabels the same column."
        : "Raw contents of this immutable data file. Deletes are never applied inside the file; they live in separate delete files and are merged at read time.",
      stats: advanced
        ? "column stats · order_id min " +
          f.bounds.lower.order_id +
          " max " +
          f.bounds.upper.order_id +
          " · " +
          f.records.length +
          " records"
        : null,
    };
  }

  if (kind === "delete") {
    const f = id ? state.deleteFiles[id] : undefined;
    if (!f) return { open: false };
    const recs = f.entries.map((e) => {
      const tgt = state.dataFiles[e.file];
      const pos = tgt ? tgt.records.findIndex((r) => r.order_id === e.order_id) : -1;
      return { file_path: "s3://warehouse/db/orders/data/" + e.file + ".parquet", pos };
    });
    const obj = {
      content: "POSITION_DELETES",
      "referenced-data-files": f.targets.map((t) => t + ".parquet"),
      "record-count": recs.length,
      records: recs,
    };
    return {
      open: true,
      pillKind: "delete",
      pill: "PARQUET",
      title: f.id + ".parquet",
      subtitle: "positional delete file → " + f.targets.join(", "),
      notes: [
        tableSpecNote(
          "Position delete files",
          sources.positionDeletes,
          "The file's columns and when it applies:",
        ),
        DELETE_COLUMNS_NOTE,
        ...(advanced ? [DELETE_JSON_NOTE] : []),
        DELETION_VECTORS_NOTE,
      ],
      view: "json",
      caption:
        "A position-delete file lists (file, row-position) pairs to skip. Readers of the referenced data files drop these rows on the fly.",
      jsonText: JSON.stringify(obj, null, 2),
      summary: null,
      deletedList: f.deletedIds.join(", "),
      showRaw: advanced,
    };
  }

  return { open: false };
}
