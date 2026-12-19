import { describe, expect, it } from "vitest";
import {
  MAX_EXPORT_BATCH_SIZE,
  MAX_QUEUE_SIZE,
  defaultPipeline,
  runPipeline,
  type PipelineConfig,
  type PipelineResult,
} from "./pipeline";

const run = (change: Partial<PipelineConfig>) => runPipeline({ ...defaultPipeline, ...change });

/** Every started span ends up in exactly one bucket. */
function accounted(r: PipelineResult): number {
  return r.droppedBySampler + r.droppedQueueFull + r.lostAtExit + r.exportFailed + r.delivered;
}

describe("runPipeline", () => {
  it("records and exports nothing without an SDK", () => {
    const r = run({ sdk: false, spans: 3000 });
    expect(r).toMatchObject({ started: 3000, recorded: 0, delivered: 0, exportCalls: 0 });
  });

  it("delivers everything in one batch when the app shuts down cleanly", () => {
    expect(run({})).toMatchObject({ recorded: 300, delivered: 300, exportCalls: 1 });
  });

  it("loses the spans still waiting for the timer when the app exits without shutdown", () => {
    expect(run({ shutdown: false })).toMatchObject({
      delivered: 0,
      lostAtExit: 300,
      exportCalls: 0,
    });
    // 3000 spans: five full batches of 512 leave at once, 440 wait for the timer.
    expect(run({ spans: 3000, shutdown: false })).toMatchObject({
      delivered: 2560,
      lostAtExit: 440,
      exportCalls: 5,
    });
  });

  it("delivers 3,000 spans in five full batches and the rest on shutdown", () => {
    expect(run({ spans: 3000 })).toMatchObject({ delivered: 3000, exportCalls: 6, lostAtExit: 0 });
  });

  describe("with the exporter down and the batch processor", () => {
    // The hung call holds one batch outside the queue; the queue refills behind it.
    it.each([true, false])(
      "drops spans past the queue behind the hung call (shutdown %s)",
      (shutdown) => {
        expect(run({ spans: 3000, exporterUp: false, shutdown })).toMatchObject({
          exportFailed: MAX_EXPORT_BATCH_SIZE,
          lostAtExit: MAX_QUEUE_SIZE,
          droppedQueueFull: 3000 - MAX_EXPORT_BATCH_SIZE - MAX_QUEUE_SIZE,
          delivered: 0,
          exportCalls: 1,
        });
      },
    );

    it("starts no export for a small burst when nothing flushes", () => {
      expect(run({ exporterUp: false, shutdown: false })).toMatchObject({
        exportCalls: 0,
        exportFailed: 0,
        lostAtExit: 300,
      });
    });

    it("hangs the shutdown flush with what the ratio sampler kept", () => {
      expect(run({ exporterUp: false, sampler: "parentbased_traceidratio" })).toMatchObject({
        droppedBySampler: 270,
        exportCalls: 1,
        exportFailed: 30,
        lostAtExit: 0,
      });
    });

    it("hangs the shutdown flush for a small burst", () => {
      expect(run({ exporterUp: false })).toMatchObject({
        exportCalls: 1,
        exportFailed: 300,
        lostAtExit: 0,
      });
    });
  });

  it("makes one export call per span with the simple processor", () => {
    expect(run({ processor: "simple" })).toMatchObject({
      delivered: 300,
      exportCalls: 300,
      lostAtExit: 0,
    });
    expect(run({ processor: "simple", exporterUp: false })).toMatchObject({
      delivered: 0,
      exportFailed: 300,
      exportCalls: 300,
    });
  });

  it("drops nine in ten spans at the sampler with a 10% ratio", () => {
    expect(run({ sampler: "parentbased_traceidratio", spans: 3000 })).toMatchObject({
      droppedBySampler: 2700,
      recorded: 300,
      delivered: 300,
    });
  });

  const configs: PipelineConfig[] = [];
  for (const sampler of ["parentbased_always_on", "parentbased_traceidratio"] as const)
    for (const processor of ["batch", "simple"] as const)
      for (const exporterUp of [true, false])
        for (const spans of [300, 3000])
          for (const shutdown of [true, false])
            configs.push({ sdk: true, sampler, processor, exporterUp, spans, shutdown });

  it.each(configs)("accounts for every span: %o", (config) => {
    expect(accounted(runPipeline(config))).toBe(config.spans);
  });
});
