// Main-thread side of the engine: a MathEngine that runs cells in a Web Worker.
//
// The worker owns nerdamer; when it needs Rust it sends an `rpc` message and this side calls
// the Tauri wrappers (src/lib/api.ts) and posts the answer back. Cancelling terminates the
// worker and spawns a fresh one (nerdamer cannot be interrupted from outside), so all
// variables and functions are lost.
//
// This module does not import nerdamer: it stays out of the main bundle.
import type { CellOutput, MathEngine, RunOptions, Settings } from "../types";
import { BUILTIN_COMPLETIONS, type Completion } from "./completions";
import type { FromWorker, ToWorker } from "./protocol";
import type { RustBackend } from "./runner";

/** The subset of `Worker` this module uses (a fake one in tests). */
export interface WorkerLike {
  postMessage(m: ToWorker): void;
  terminate(): void;
  onmessage: ((ev: { data: FromWorker }) => void) | null;
  onerror: ((ev: { message?: string }) => void) | null;
}

/** Rejection of runCell when the computation was stopped with cancel(). */
export class EngineCancelled extends Error {
  constructor() {
    super("Se detuvo el cálculo.");
    this.name = "EngineCancelled";
  }
}

export function isCancelled(e: unknown): boolean {
  return e instanceof EngineCancelled;
}

export const CRASH_MESSAGE =
  "El motor de cálculo se detuvo inesperadamente (¿falta de memoria?). Las variables se reiniciaron; vuelve a ejecutar las celdas anteriores o usa Ejecutar todo.";

/** Completions of a fresh engine (before the worker reports any): builtins + the default unit. */
function initialCompletions(): Completion[] {
  return [...BUILTIN_COMPLETIONS, { label: "i", type: "constant", detail: "Unidad imaginaria" }];
}

export function createWorkerEngine(spawn: () => WorkerLike, backend: RustBackend): MathEngine {
  let worker: WorkerLike;
  let nextId = 1;
  const pending = new Map<number, { resolve: (o: CellOutput) => void; reject: (e: Error) => void }>();
  let cache: Completion[] = initialCompletions();

  function rejectAll(err: () => Error) {
    const all = [...pending.values()];
    pending.clear();
    for (const p of all) p.reject(err());
  }

  async function serveRpc(w: WorkerLike, m: Extract<FromWorker, { type: "rpc" }>) {
    let reply: ToWorker;
    try {
      const fn = backend[m.method] as (a: unknown) => Promise<unknown>;
      reply = { type: "rpc-result", id: m.id, ok: true, value: await fn(m.args) };
    } catch (e) {
      reply = { type: "rpc-result", id: m.id, ok: false, error: e instanceof Error ? e.message : String(e) };
    }
    // The worker may have been cancelled while Rust was working: drop the answer.
    if (w === worker) w.postMessage(reply);
  }

  function onMessage(w: WorkerLike, m: FromWorker) {
    if (w !== worker) return; // late message from a terminated worker
    switch (m.type) {
      case "rpc":
        void serveRpc(w, m);
        break;
      case "result": {
        cache = m.completions;
        const p = pending.get(m.id);
        pending.delete(m.id);
        p?.resolve(m.output);
        break;
      }
      case "failed": {
        const p = pending.get(m.id);
        pending.delete(m.id);
        p?.reject(new Error(m.error));
        break;
      }
      case "completions":
        cache = m.completions;
        break;
    }
  }

  function start() {
    const w = spawn();
    worker = w;
    w.onmessage = (ev) => onMessage(w, ev.data);
    w.onerror = () => {
      if (w !== worker) return;
      w.terminate();
      start();
      cache = initialCompletions();
      rejectAll(() => new Error(CRASH_MESSAGE));
    };
  }

  start();

  return {
    reset() {
      cache = initialCompletions();
      worker.postMessage({ type: "reset" });
    },
    runCell(source: string, settings: Settings, opts?: RunOptions): Promise<CellOutput> {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({
          type: "run",
          id,
          source,
          settings,
          ...(opts?.isolated ? { isolated: true } : {}),
          ...(opts?.params ? { params: opts.params } : {}),
        });
      });
    },
    completions() {
      return cache;
    },
    cancel() {
      worker.terminate();
      start();
      cache = initialCompletions();
      rejectAll(() => new EngineCancelled());
    },
  };
}
