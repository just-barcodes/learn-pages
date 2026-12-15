const ICEBERG_SPEC_URL = "https://iceberg.apache.org/spec/";
const ICEBERG_DOCS_URL = "https://iceberg.apache.org/docs/latest/";

/** Primary sources the page links to. The spec anchors point into the Iceberg table spec. */
export const sources = {
  formatVersioning: ICEBERG_SPEC_URL + "#format-versioning",
  scanPlanning: ICEBERG_SPEC_URL + "#scan-planning",
  tableMetadata: ICEBERG_SPEC_URL + "#table-metadata",
  manifestLists: ICEBERG_SPEC_URL + "#manifest-lists",
  manifests: ICEBERG_SPEC_URL + "#manifests",
  columnProjection: ICEBERG_SPEC_URL + "#column-projection",
  v2RowLevelDeletes: ICEBERG_SPEC_URL + "#version-2-row-level-deletes",
  positionDeletes: ICEBERG_SPEC_URL + "#position-delete-files",
  equalityDeletes: ICEBERG_SPEC_URL + "#equality-delete-files",
  deletionVectors: ICEBERG_SPEC_URL + "#deletion-vectors",
  rowLineage: ICEBERG_SPEC_URL + "#row-lineage",
  restCatalog: "https://iceberg.apache.org/rest-catalog-spec/",
  engines: "https://iceberg.apache.org/multi-engine-support/",
  partitionEvolution: ICEBERG_SPEC_URL + "#partition-evolution",
  writeProperties: ICEBERG_DOCS_URL + "configuration/#write-properties",
  compactDataFiles: ICEBERG_DOCS_URL + "maintenance/#compact-data-files",
  expireSnapshots: ICEBERG_DOCS_URL + "maintenance/#expire-snapshots",
  removeOldMetadata: ICEBERG_DOCS_URL + "maintenance/#remove-old-metadata-files",
  deleteOrphanFiles: ICEBERG_DOCS_URL + "maintenance/#delete-orphan-files",
  rewritePositionDeletes: ICEBERG_DOCS_URL + "maintenance/#rewrite-position-delete-files",
  partitionEvolutionDocs: ICEBERG_DOCS_URL + "evolution/#partition-evolution",
  sparkProcedureExpireSnapshots: ICEBERG_DOCS_URL + "spark-procedures/#expire_snapshots",
  sparkProcedureRemoveOrphanFiles: ICEBERG_DOCS_URL + "spark-procedures/#remove_orphan_files",
  sparkProcedureRewriteDataFiles: ICEBERG_DOCS_URL + "spark-procedures/#rewrite_data_files",
} as const;
