import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EngineCancelled } from "../engine/workerEngine";
import { DEFAULT_SETTINGS, type Cell, type CellOutput, type MathEngine } from "../types";
import { toasts } from "../ui/state.svelte";
import { SLOW_MS, STOP_MSG, SheetRuns } from "./runs.svelte";

/** Engine whose computations finish when the test says so. */
function fakeEngine() {
  const calls: { source: string; isolated: boolean; resolve: (o: CellOutput) => void; reject: (e: unknown) => void }[] = [];
  const log: string[] = [];
  const engine: MathEngine = {
    reset: () => log.push("reset"),
    runCell: (source, _settings, opts) =>
      new Promise<CellOutput>((resolve, reject) => {
        log.push(`run ${source}`);
        calls.push({ source, isolated: !!opts?.isolated, resolve, reject });
      }),
    completions: () => [],
    cancel: () => {
      log.push("cancel");
      for (const c of calls.splice(0)) c.reject(new EngineCancelled());
    },
  };
  /** Finishes the oldest pending computation with a text result equal to its source. */
  const finish = async () => {
    await vi.waitFor(() => expect(calls.length).toBeGreaterThan(0));
    const c = calls.shift()!;
    c.resolve({ items: [{ kind: "text", line: 0, text: c.source }], durationMs: 1 } as unknown as CellOutput);
    await flush();
  };
  return { engine, calls, log, finish };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));
const cell = (id: string, source: string, type: Cell["type"] = "math"): Cell => ({ id, type, source });

function setup(cells: Cell[]) {
  const e = fakeEngine();
  const sheet = { cells, settings: { ...DEFAULT_SETTINGS } };
  return { ...e, sheet, runs: new SheetRuns(e.engine, () => sheet) };
}

beforeEach(() => toasts.splice(0));

describe("SheetRuns", () => {
  it("runs a cell: output, source it ran and execution number", async () => {
    const { runs, finish } = setup([cell("a", "1+1")]);
    const p = runs.runCell("a");
    expect(runs.running).toEqual({ a: true });
    expect(runs.anyRunning).toBe(true);
    await finish();
    await p;
    expect(runs.outputs.a.items).toHaveLength(1);
    expect(runs.ran.a).toBe("1+1");
    expect(runs.counters.a).toBe(1);
    expect(runs.running).toEqual({});
  });

  it("an output becomes stale when the source changes", async () => {
    const { runs, sheet, finish } = setup([cell("a", "1")]);
    const p = runs.runCell("a");
    await finish();
    await p;
    expect(runs.isStale(sheet.cells[0])).toBe(false);
    sheet.cells[0].source = "2";
    expect(runs.isStale(sheet.cells[0])).toBe(true);
    expect(runs.isStale(cell("never-ran", ""))).toBe(false);
  });

  it("empty cells finish at once with no items; text cells and unknown ids are ignored", async () => {
    const { runs, log } = setup([cell("a", "  "), cell("t", "# hola", "markdown")]);
    await runs.runCell("a");
    expect(runs.outputs.a).toEqual({ items: [], durationMs: 0 });
    await runs.runCell("t");
    await runs.runCell("nope");
    expect(runs.outputs.t).toBeUndefined();
    expect(log).toEqual([]);
  });

  it("passes the isolated flag and turns engine failures into an error item", async () => {
    const { runs, calls } = setup([{ ...cell("a", "x"), isolated: true }]);
    runs.runCell("a");
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].isolated).toBe(true);
    calls[0].reject(new Error("se rompió"));
    await flush();
    expect(runs.outputs.a.items[0]).toMatchObject({ kind: "error", message: "se rompió" });
  });

  it("runAll resets the engine and runs every math cell in order, reporting progress", async () => {
    const { runs, log, finish } = setup([cell("a", "1"), cell("t", "txt", "markdown"), cell("b", "2")]);
    const p = runs.runAll();
    expect(Object.keys(runs.running)).toEqual(["a", "b"]);
    await vi.waitFor(() => expect(runs.progress).toEqual({ done: 0, total: 2 }));
    await finish();
    expect(runs.progress).toEqual({ done: 1, total: 2 });
    await finish();
    await p;
    expect(runs.progress).toBeNull();
    expect(log).toEqual(["reset", "run 1", "run 2"]);
    expect(runs.counters).toEqual({ a: 1, b: 2 });
  });

  it("markStaleFrom marks that math cell and every one after it", async () => {
    const { runs, finish } = setup([cell("a", "1"), cell("b", "2"), cell("c", "3")]);
    const p = runs.runAll();
    await finish();
    await finish();
    await finish();
    await p;
    runs.markStaleFrom("b");
    expect(Object.keys(runs.ran)).toEqual(["a"]);
  });

  it("stop cancels the running cell and skips the queued ones", async () => {
    const { runs, sheet, calls, log } = setup([cell("a", "1"), cell("b", "2")]);
    runs.runCell("a");
    const pb = runs.runCell("b");
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    runs.stop();
    await pb;
    expect(log).toEqual(["run 1", "cancel"]);
    expect(runs.running).toEqual({});
    expect(runs.outputs.a.items[0]).toMatchObject({ kind: "error", message: STOP_MSG });
    expect(runs.ran).toEqual({ a: "1" });
    expect(runs.isStale(sheet.cells[0])).toBe(false);
    expect(runs.outputs.b).toBeUndefined();
    expect(toasts.map((t) => t.text)).toEqual([STOP_MSG]);
  });

  it("stop with nothing running does nothing", () => {
    const { runs, log } = setup([cell("a", "1")]);
    runs.stop();
    expect(log).toEqual([]);
    expect(toasts).toHaveLength(0);
  });

  it("stop marks every previous output stale (the engine restarted empty)", async () => {
    const { runs, sheet, finish, calls } = setup([cell("a", "1"), cell("b", "2")]);
    const p = runs.runCell("a");
    await finish();
    await p;
    runs.runCell("b");
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    const gen = runs.generation;
    runs.stop();
    expect(runs.generation).not.toBe(gen);
    expect(runs.isStale(sheet.cells[0])).toBe(true);
  });

  it("flags a slow computation after SLOW_MS", async () => {
    vi.useFakeTimers();
    try {
      const { runs, calls } = setup([cell("a", "1")]);
      runs.runCell("a");
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(SLOW_MS - 1);
      expect(runs.slowId).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(runs.slowId).toBe("a");
      calls[0].resolve({ items: [], durationMs: 0 });
      await vi.advanceTimersByTimeAsync(0);
      expect(runs.slowId).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("clear drops the outputs and the result of a computation in flight", async () => {
    const { runs, calls, log } = setup([cell("a", "1")]);
    const p = runs.runCell("a");
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    runs.clear();
    await p;
    expect(log).toEqual(["run 1", "cancel"]);
    expect(runs.outputs).toEqual({});
    expect(runs.counters).toEqual({});
  });

  it("forget removes a cell's output", async () => {
    const { runs, finish } = setup([cell("a", "1")]);
    const p = runs.runCell("a");
    await finish();
    await p;
    runs.forget("a");
    expect(runs.outputs).toEqual({});
    expect(runs.ran).toEqual({});
    expect(runs.counters).toEqual({});
  });

  it("empty cells take no execution number; Ejecutar todo still counts them in its progress", async () => {
    const { runs, finish } = setup([cell("a", ""), cell("b", "1+1"), cell("c", "  "), cell("d", "2")]);
    const p = runs.runAll();
    await vi.waitFor(() => expect(runs.progress).toEqual({ done: 1, total: 4 })); // the empty first cell counts
    await finish();
    await finish();
    await p;
    expect(runs.counters).toEqual({ b: 1, d: 2 });
    expect(runs.outputs.a).toEqual({ items: [], durationMs: 0 });
    expect(runs.isStale(cell("a", ""))).toBe(false);
    expect(runs.progress).toBeNull();
  });

  it("emptying a numbered cell and rerunning removes its number", async () => {
    const c = cell("a", "1");
    const { runs, finish } = setup([c]);
    const p = runs.runCell("a");
    await finish();
    await p;
    expect(runs.counters.a).toBe(1);
    c.source = "";
    await runs.runCell("a");
    expect(runs.counters).toEqual({});
  });
});

afterEach(() => vi.useRealTimers());
