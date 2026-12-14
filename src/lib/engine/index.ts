// Public entry of the engine. The app runs cells in a Web Worker (worker.ts) so that a long
// Nerdamer computation never freezes the UI and can be stopped. See docs/ARCHITECTURE.md.
//
// This module does not import nerdamer (it lives in the worker bundle). The in-thread engine
// used by the tests is in local.ts; the pure cell runner in runner.ts.
import { integrateNumeric, sampleFunction, sampleSurface } from "../api";
import type { MathEngine } from "../types";
import { createWorkerEngine, type WorkerLike } from "./workerEngine";

export { EngineCancelled, isCancelled } from "./workerEngine";
export { translateError } from "./errors";

export function createEngine(): MathEngine {
  return createWorkerEngine(
    () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }) as unknown as WorkerLike,
    { sampleFunction, sampleSurface, integrateNumeric },
  );
}
