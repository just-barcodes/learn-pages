// Model of one service's tracing SDK during a burst. N spans end within one
// second, and the process exits two seconds later, before the batch
// processor's 5-second timer fires. Defaults are the specification's:
// maxQueueSize 2048, maxExportBatchSize 512, scheduledDelayMillis 5000.
//
// Simplified on purpose:
// - An exporter that is up keeps pace, so the queue never fills while it is up.
// - An exporter that is down never answers. The batch processor takes a batch out
//   of the queue for each export call and exports one batch at a time, so its
//   first call hangs until the process exits. The queue refills behind it and
//   nothing else leaves. With the simple processor every span gets its own call,
//   and every call is still waiting when the process exits. The 30-second export
//   timeout would end a call only after that. Retry timing, which varies by SDK,
//   is left out.
// - A 10% ratio sampler keeps exactly a tenth of the spans.

export const MAX_QUEUE_SIZE = 2048;
export const MAX_EXPORT_BATCH_SIZE = 512;
/** The burst sizes the inspector offers: one under a full batch, one over the queue. */
export const BURST_SIZES = [300, 3000] as const;

export const SCHEDULED_DELAY_SECONDS = 5;
/** Time limit for one export call, longer than the process lives here. */
export const EXPORT_TIMEOUT_SECONDS = 30;
/** Second at which the process exits. The burst fills second 1. */
export const EXIT_AT_SECONDS = 3;
const SAMPLE_RATIO = 0.1;

export interface PipelineConfig {
  /** Whether the application installed and registered an SDK. Without one, the API is a no-op. */
  sdk: boolean;
  sampler: "parentbased_always_on" | "parentbased_traceidratio";
  processor: "batch" | "simple";
  exporterUp: boolean;
  /** Spans ended in the burst. */
  spans: number;
  /** Whether the application calls shutdown on the tracer provider before it exits. */
  shutdown: boolean;
}

export const defaultPipeline: PipelineConfig = {
  sdk: true,
  sampler: "parentbased_always_on",
  processor: "batch",
  exporterUp: true,
  spans: 300,
  shutdown: true,
};

export interface PipelineResult {
  /** Spans the code started through the API. */
  started: number;
  /** Spans the sampler dropped (non-recording). */
  droppedBySampler: number;
  /** Spans that reached the span processor. */
  recorded: number;
  /** Spans the batch processor dropped because its queue was full. */
  droppedQueueFull: number;
  /** Spans still in the queue when the process exited. */
  lostAtExit: number;
  /** Spans in export calls still waiting for an answer when the process exited. */
  exportFailed: number;
  /** Spans the backend accepted. */
  delivered: number;
  /** Export calls made (OTLP requests). */
  exportCalls: number;
}

export function runPipeline(c: PipelineConfig): PipelineResult {
  const emptyResult = {
    started: c.spans,
    droppedBySampler: 0,
    recorded: 0,
    droppedQueueFull: 0,
    lostAtExit: 0,
    exportFailed: 0,
    delivered: 0,
    exportCalls: 0,
  };
  if (!c.sdk) return emptyResult;

  const recorded =
    c.sampler === "parentbased_traceidratio" ? Math.round(c.spans * SAMPLE_RATIO) : c.spans;
  const afterSampler = { ...emptyResult, droppedBySampler: c.spans - recorded, recorded };

  if (c.processor === "simple") {
    // One export call per span, as each span ends. Nothing waits in a queue.
    return c.exporterUp
      ? { ...afterSampler, delivered: recorded, exportCalls: recorded }
      : { ...afterSampler, exportFailed: recorded, exportCalls: recorded };
  }

  if (!c.exporterUp) {
    // An export starts when a full batch is waiting or when shutdown flushes. That
    // first call takes its batch out of the queue and hangs until the export timeout,
    // which comes after the process exits. The queue
    // refills, drops new spans past its capacity, and is lost when the process exits.
    const exportStarts = recorded >= MAX_EXPORT_BATCH_SIZE || c.shutdown;
    const inCall = exportStarts ? Math.min(recorded, MAX_EXPORT_BATCH_SIZE) : 0;
    const queued = Math.min(recorded - inCall, MAX_QUEUE_SIZE);
    return {
      ...afterSampler,
      droppedQueueFull: recorded - inCall - queued,
      exportFailed: inCall,
      lostAtExit: queued,
      exportCalls: inCall > 0 ? 1 : 0,
    };
  }

  // Full batches go out as soon as the queue holds 512 spans. The rest waits for
  // the 5-second timer, which the exit comes before, unless shutdown flushes it.
  const fullBatches = Math.floor(recorded / MAX_EXPORT_BATCH_SIZE);
  const tail = recorded - fullBatches * MAX_EXPORT_BATCH_SIZE;
  if (c.shutdown) {
    return { ...afterSampler, delivered: recorded, exportCalls: fullBatches + (tail > 0 ? 1 : 0) };
  }
  return {
    ...afterSampler,
    delivered: fullBatches * MAX_EXPORT_BATCH_SIZE,
    lostAtExit: tail,
    exportCalls: fullBatches,
  };
}
