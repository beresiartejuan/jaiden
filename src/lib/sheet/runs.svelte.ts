// Execution of the open sheet's math and plot cells (a plot cell runs its plot(...) command): one queue to the engine, the outputs, which outputs
// are stale, the "Ejecutar todo" progress and the stop button. See docs/ARCHITECTURE.md.
import { isCancelled } from "../engine";
import { isRunnableCell, type Cell, type CellOutput, type MathEngine, type Settings } from "../types";
import { errMsg, showToast } from "../ui/state.svelte";
import { runParams } from "./plotSpec";

/** A computation running longer than this offers a "Detener" button in its cell. */
export const SLOW_MS = 5000;
export const STOP_MSG =
  "Se detuvo el cálculo. Las variables se reiniciaron; vuelve a ejecutar las celdas anteriores o usa Ejecutar todo.";

interface RunnableSheet {
  cells: Cell[];
  settings: Settings;
}

export class SheetRuns {
  outputs = $state<Record<string, CellOutput>>({});
  /** Source each output was computed from; an output is stale when it no longer matches. */
  ran = $state<Record<string, string>>({});
  /** Execution order number shown in the gutter ("[3]"). */
  counters = $state<Record<string, number>>({});
  /** Cells queued or running. */
  running = $state<Record<string, boolean>>({});
  /** "Ejecutar todo" in progress (cells finished / total), for the top bar. */
  progress = $state<{ done: number; total: number } | null>(null);
  /** Cell whose computation has been running for more than SLOW_MS. */
  slowId = $state<string | null>(null);
  readonly anyRunning = $derived(Object.keys(this.running).length > 0);

  /** Cell whose computation is in progress in the engine (not just queued). */
  #executingId: string | null = null;
  #slowTimer: ReturnType<typeof setTimeout> | undefined;
  #execCount = 0;
  /** Bumped to invalidate everything queued (stop, another sheet loaded). */
  #gen = 0;
  #queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly engine: MathEngine,
    private readonly sheet: () => RunnableSheet,
  ) {}

  /** Changes whenever queued work is invalidated (to detect that a run was stopped). */
  get generation(): number {
    return this.#gen;
  }

  isStale(cell: Cell): boolean {
    return cell.id in this.outputs && this.ran[cell.id] !== cell.source;
  }

  /** Drops the output of a cell (deleted or no longer runnable). */
  forget(id: string): void {
    delete this.outputs[id];
    delete this.ran[id];
    delete this.counters[id];
  }

  /** The context of this cell and of every runnable cell after it changed: their outputs are stale. */
  markStaleFrom(id: string): void {
    const cells = this.sheet().cells;
    const i = cells.findIndex((c) => c.id === id);
    for (const c of cells.slice(Math.max(i, 0))) if (isRunnableCell(c)) delete this.ran[c.id];
  }

  #enqueue(fn: () => Promise<void>): Promise<void> {
    this.#queue = this.#queue.then(fn).catch(() => {});
    return this.#queue;
  }

  async #execOne(cell: Cell, g: number): Promise<void> {
    const src = cell.source;
    let out: CellOutput = { items: [], durationMs: 0 };
    if (src.trim()) {
      this.#executingId = cell.id;
      this.#slowTimer = setTimeout(() => {
        if (this.#executingId === cell.id) this.slowId = cell.id;
      }, SLOW_MS);
      try {
        // A plot cell binds its adjustable constants (free symbols) to the form's slider values.
        const opts = cell.type === "plot" && cell.plot ? { params: runParams($state.snapshot(cell.plot)) } : { isolated: !!cell.isolated };
        out = await this.engine.runCell(src, $state.snapshot(this.sheet().settings), opts);
      } catch (e) {
        if (isCancelled(e)) return; // stop() already wrote the output
        out = { items: [{ kind: "error", line: 0, message: errMsg(e) }], durationMs: 0 };
      } finally {
        clearTimeout(this.#slowTimer);
        if (this.#executingId === cell.id) this.#executingId = this.slowId = null;
      }
    }
    if (g !== this.#gen) return;
    this.outputs[cell.id] = out;
    this.ran[cell.id] = src;
    // An empty cell computes nothing: it takes no number (a new sheet's first real run is [1]).
    if (src.trim()) this.counters[cell.id] = ++this.#execCount;
    else delete this.counters[cell.id];
  }

  runCell(id: string): Promise<void> {
    const cell = this.sheet().cells.find((c) => c.id === id);
    if (!cell || !isRunnableCell(cell)) return Promise.resolve();
    const g = this.#gen;
    this.running[id] = true;
    return this.#enqueue(async () => {
      try {
        if (g === this.#gen) await this.#execOne(cell, g);
      } finally {
        delete this.running[id];
      }
    });
  }

  /** Resets the engine and runs every math and plot cell in order. */
  runAll(): Promise<void> {
    const g = this.#gen;
    const ids = this.sheet().cells.filter(isRunnableCell).map((c) => c.id);
    for (const id of ids) this.running[id] = true;
    return this.#enqueue(async () => {
      if (g === this.#gen) this.engine.reset();
      // Runs are serialized by the queue, so only one "Ejecutar todo" reports progress at a time.
      let done = 0;
      if (g === this.#gen) this.progress = { done, total: ids.length };
      try {
        for (const id of ids) {
          try {
            const c = this.sheet().cells.find((x) => x.id === id);
            if (c && g === this.#gen) await this.#execOne(c, g);
          } finally {
            delete this.running[id];
            if (g === this.#gen) this.progress = { done: ++done, total: ids.length };
          }
        }
      } finally {
        this.progress = null;
      }
    });
  }

  #cancelExecuting(): void {
    clearTimeout(this.#slowTimer);
    this.#executingId = this.slowId = null;
  }

  /**
   * Stop button (cell or top bar): cancels the computation in progress and everything queued.
   * The engine restarts empty, so every previous output is marked stale (they no longer match
   * the engine state) and the user is told to run the cells again.
   */
  stop(): void {
    if (!this.anyRunning) return;
    const id = this.#executingId;
    this.#gen++; // queued cells are skipped
    this.engine.cancel();
    this.#cancelExecuting();
    this.running = {};
    this.progress = null;
    this.ran = {};
    const cell = id ? this.sheet().cells.find((c) => c.id === id) : undefined;
    if (cell) {
      this.outputs[cell.id] = { items: [{ kind: "error", line: 0, message: STOP_MSG }], durationMs: 0 };
      this.ran[cell.id] = cell.source;
    }
    showToast(STOP_MSG, "info", 8000);
  }

  /** Another sheet is being loaded: drop everything (call before replacing the sheet, then `runAll`). */
  clear(): void {
    this.#gen++;
    if (this.#executingId) {
      // A long computation from the previous sheet would delay the new one: drop it.
      this.engine.cancel();
      this.#cancelExecuting();
    }
    this.outputs = {};
    this.ran = {};
    this.counters = {};
    this.running = {};
    this.#execCount = 0;
  }
}
