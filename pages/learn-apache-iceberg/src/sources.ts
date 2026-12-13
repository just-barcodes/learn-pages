const ICEBERG_SPEC_URL = "https://iceberg.apache.org/spec/";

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
  writeProperties: "https://iceberg.apache.org/docs/latest/configuration/#write-properties",
} as const;
