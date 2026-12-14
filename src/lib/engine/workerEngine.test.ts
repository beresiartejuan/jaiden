// The worker protocol, tested in-thread: a fake Worker connects workerEngine.ts (main side)
// with workerCore.ts (worker side) through asynchronous, structured-cloned messages.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, type CellOutput, type MathEngine } from "../types";
import type { FromWorker, ToWorker } from "./protocol";
import type { Runner, RustBackend } from "./runner";
import { createWorkerCore } from "./workerCore";
import { CRASH_MESSAGE, EngineCancelled, createWorkerEngine, isCancelled, type WorkerLike } from "./workerEngine";

interface FakeWorker extends WorkerLike {
  terminated: boolean;
  /** Messages the worker received. */
  inbox: ToWorker[];
}

function fakeSpawner(makeRunner?: (b: RustBackend) => Runner) {
  const workers: FakeWorker[] = [];
  const spawn = () => {
    const w: FakeWorker = {
      terminated: false,
      inbox: [],
      onmessage: null,
      onerror: null,
      postMessage(m) {
        if (w.terminated) return;
        w.inbox.push(m);
        const copy = structuredClone(m);
        setTimeout(() => !w.terminated && core(copy));
      },
      terminate() {
        w.terminated = true;
      },
    };
    const core = createWorkerCore((m: FromWorker) => {
      if (w.terminated) return;
      const copy = structuredClone(m);
      setTimeout(() => !w.terminated && w.onmessage?.({ data: copy }));
    }, makeRunner);
    workers.push(w);
    return w;
  };
  return { spawn, workers };
}

function backend(overrides: Partial<RustBackend> = {}): RustBackend {
  return {
    sampleFunction: vi.fn(async () => ({ xs: [0, 1], ys: [0, 1] })),
    sampleSurface: vi.fn(async () => ({ xs: [0], ys: [0], zs: [0] })),
    integrateNumeric: vi.fn(async () => ({ value: 2, errorEstimate: 0 })),
    ...overrides,
  };
}

const S = { ...DEFAULT_SETTINGS };
let engine: MathEngine;

describe("worker engine with the real runner", () => {
  let be: RustBackend;
  let fake: ReturnType<typeof fakeSpawner>;
  beforeEach(() => {
    be = backend();
    fake = fakeSpawner();
    engine = createWorkerEngine(fake.spawn, be);
    engine.reset();
  });

  it("runs cells and keeps state between them", async () => {
    await engine.runCell("a = 3\nf(x) = x^2", S);
    const out = await engine.runCell("f(a)", S);
    expect(out.items).toMatchObject([{ kind: "result", text: "9" }]);
  });

  it("routes Rust calls through RPC to the main-thread backend", async () => {
    const out = await engine.runCell("plot(x^2, x, 0, 1)\nnintegrate(x, x, 0, 2)", S);
    expect(out.items.map((i) => i.kind)).toEqual(["plot", "numeric"]);
    expect(be.sampleFunction).toHaveBeenCalledWith(expect.objectContaining({ expr: "x^2", var: "x", xMin: 0, xMax: 1 }));
    expect(be.integrateNumeric).toHaveBeenCalledWith(expect.objectContaining({ expr: "x", a: 0, b: 2 }));
  });

  it("Rust errors come back as Spanish cell errors", async () => {
    engine = createWorkerEngine(fake.spawn, backend({ integrateNumeric: vi.fn(async () => Promise.reject("La integral diverge")) }));
    const out = await engine.runCell("nintegrate(1/x, x, 0, 1)", S);
    expect(out.items).toEqual([{ kind: "error", line: 1, message: "La integral diverge" }]);
  });

  it("caches completions after each run and clears them on reset", async () => {
    const labels = () => engine.completions().map((c) => c.label);
    expect(labels()).toContain("diff");
    expect(labels()).not.toContain("myVar");
    await engine.runCell("myVar = 1", S);
    expect(labels()).toContain("myVar");
    engine.reset();
    expect(labels()).not.toContain("myVar");
  });

  it("applies the imaginary unit setting inside the worker", async () => {
    const out = await engine.runCell("sqrt(-4)", { ...S, imaginaryUnit: "j" });
    expect((out.items[0] as Extract<CellOutput["items"][number], { kind: "result" }>).text).toBe("2*j");
    expect(engine.completions().filter((c) => c.detail === "Unidad imaginaria").map((c) => c.label)).toEqual(["j"]);
    engine.reset();
  });

  it("reset is ordered after a run that is still waiting for Rust", async () => {
    let release!: () => void;
    const slow = backend({
      sampleFunction: vi.fn(() => new Promise<{ xs: number[]; ys: number[] }>((r) => (release = () => r({ xs: [], ys: [] })))),
    });
    engine = createWorkerEngine(fake.spawn, slow);
    const p = engine.runCell("k = 2\nplot(k*x, x, 0, 1)\nk", S);
    engine.reset();
    await vi.waitFor(() => expect(slow.sampleFunction).toHaveBeenCalled());
    release();
    const out = await p;
    expect(out.items.at(-1)).toMatchObject({ kind: "result", text: "2" }); // reset did not run mid-cell
    expect((await engine.runCell("k", S)).items[0]).toMatchObject({ text: "k" }); // ...but before the next one
  });
});

describe("cancel", () => {
  it("rejects pending runs, terminates the worker and starts a fresh one", async () => {
    const fake = fakeSpawner();
    const hang = backend({ sampleFunction: vi.fn(() => new Promise<never>(() => {})) });
    engine = createWorkerEngine(fake.spawn, hang);
    await engine.runCell("zz = 1", S);
    const running = engine.runCell("plot(x, x, 0, 1)", S);
    const queued = engine.runCell("1 + 1", S);
    await vi.waitFor(() => expect(hang.sampleFunction).toHaveBeenCalled());

    engine.cancel();
    await expect(running).rejects.toBeInstanceOf(EngineCancelled);
    await expect(queued).rejects.toSatisfy(isCancelled);
    expect(fake.workers).toHaveLength(2);
    expect(fake.workers[0].terminated).toBe(true);
    expect(engine.completions().map((c) => c.label)).not.toContain("zz");

    const out = await engine.runCell("2 + 3", S);
    expect(out.items).toMatchObject([{ kind: "result", text: "5" }]);
  });

  it("drops the Rust answer of a cancelled worker", async () => {
    const fake = fakeSpawner();
    let release!: () => void;
    const be = backend({
      integrateNumeric: vi.fn(() => new Promise<{ value: number; errorEstimate: number }>((r) => (release = () => r({ value: 1, errorEstimate: 0 })))),
    });
    engine = createWorkerEngine(fake.spawn, be);
    const p = engine.runCell("nintegrate(x, x, 0, 1)", S);
    await vi.waitFor(() => expect(be.integrateNumeric).toHaveBeenCalled());
    engine.cancel();
    await expect(p).rejects.toBeInstanceOf(EngineCancelled);
    release();
    await new Promise((r) => setTimeout(r, 5));
    expect(fake.workers[0].inbox.some((m) => m.type === "rpc-result")).toBe(false);
    expect(fake.workers[1].inbox.some((m) => m.type === "rpc-result")).toBe(false);
  });

  it("a crashed worker rejects pending runs with a Spanish message and is replaced", async () => {
    const fake = fakeSpawner(() => ({
      reset() {},
      completions: () => [],
      runCell: () => new Promise<CellOutput>(() => {}),
    }));
    engine = createWorkerEngine(fake.spawn, backend());
    const p = engine.runCell("x", S);
    fake.workers[0].onerror?.({ message: "out of memory" });
    await expect(p).rejects.toThrow(CRASH_MESSAGE);
    expect(fake.workers).toHaveLength(2);
  });
});
