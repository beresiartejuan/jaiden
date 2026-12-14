// In-thread engine (no Web Worker): used by the tests. It cannot be cancelled.
import { integrateNumeric, sampleFunction, sampleSurface } from "../api";
import type { MathEngine } from "../types";
import { createRunner } from "./runner";

export function createLocalEngine(): MathEngine {
  const runner = createRunner({ sampleFunction, sampleSurface, integrateNumeric });
  return { ...runner, cancel() {} };
}
