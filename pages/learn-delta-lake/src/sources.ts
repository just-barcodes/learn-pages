const PROTOCOL_URL = "https://github.com/delta-io/delta/blob/master/PROTOCOL.md";
const DOCS_URL = "https://docs.delta.io/";

/** Primary sources the page links to. The protocol anchors point into the Delta transaction log protocol. */
export const sources = {
  protocolEvolution: PROTOCOL_URL + "#protocol-evolution",
  actionReconciliation: PROTOCOL_URL + "#action-reconciliation",
  deltaLogEntries: PROTOCOL_URL + "#delta-log-entries",
  addAndRemoveFile: PROTOCOL_URL + "#add-file-and-remove-file",
  deletionVectors: PROTOCOL_URL + "#deletion-vectors",
  deletionVectorFormat: PROTOCOL_URL + "#deletion-vector-format",
  checkpoints: PROTOCOL_URL + "#checkpoints",
  liquidClustering: DOCS_URL + "delta-clustering/",
  changeDataFeed: DOCS_URL + "delta-change-data-feed/",
  uniform: DOCS_URL + "delta-uniform/",
  concurrencyControl: DOCS_URL + "concurrency-control/",
  featuresByProtocolVersion: DOCS_URL + "versioning/#features-by-protocol-version",
  vacuum: DOCS_URL + "delta-utility/#remove-files-no-longer-referenced-by-a-delta-table",
  dataRetention: DOCS_URL + "delta-batch/#data-retention",
  tableProperties: DOCS_URL + "table-properties/",
  compaction: DOCS_URL + "optimizations-oss/#compaction-bin-packing",
  autoCompaction: DOCS_URL + "optimizations-oss/#auto-compaction",
  deletionVectorsDocs: DOCS_URL + "delta-deletion-vectors/",
  enableDeletionVectors: DOCS_URL + "delta-deletion-vectors/#enable-deletion-vectors",
  applyDeletionVectors: DOCS_URL + "delta-deletion-vectors/#apply-changes-to-parquet-data-files",
  /** The delta.checkpointInterval default in Delta Spark, pinned to one commit. */
  checkpointIntervalDefault:
    "https://github.com/delta-io/delta/blob/b4199811353b4205e5ab1c6b095d086601bd74e8/spark/src/main/scala/org/apache/spark/sql/delta/DeltaConfig.scala#L480-L485",
} as const;
