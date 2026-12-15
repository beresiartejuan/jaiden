// Isolated evaluation for the assistant's `evaluate` tool.
//
// The sheet's engine is one stateful Nerdamer instance (variables and functions persist between
// cells), so evaluating there would change the sheet's state. Instead a SECOND engine instance
// (its own Worker in the app) is kept as a scratch pad: before an expression it is seeded by
// replaying the sheet's math cells in order (cached until those sources/settings change), then the
// expression runs there. The sheet engine, outputs and cells are never touched.
import type { CellOutput, MathEngine, Settings } from "../types";

export const EVALUATE_TIMEOUT_MS = 20_000;

/** True if the expression defines something (so the scratch engine must be re-seeded afterwards). */
const DEFINES = /(^|[^=<>!:])=(?!=)/m;

/** A math cell to replay: its source, or the source plus the isolated flag (isolated cells leave no trace). */
export type ReplayCell = string | { source: string; isolated?: boolean };

export interface ScratchEvaluator {
  evaluate(expression: string, mathSources: ReplayCell[], settings: Settings): Promise<CellOutput>;
  /** Aborts the evaluation in progress (the scratch engine restarts empty). */
  cancel(): void;
}

export function createScratchEvaluator(makeEngine: () => MathEngine, timeoutMs = EVALUATE_TIMEOUT_MS): ScratchEvaluator {
  let engine: MathEngine | null = null;
  let seeded: string | null = null;

  const cancel = () => {
    engine?.cancel();
    seeded = null;
  };

  return {
    cancel,
    async evaluate(expression, mathSources, settings) {
      engine ??= makeEngine();
      const eng = engine;
      const key = JSON.stringify([settings, mathSources]);
      const job = (async () => {
        if (seeded !== key) {
          seeded = null;
          eng.reset();
          for (const c of mathSources) {
            const src = typeof c === "string" ? c : c.source;
            if (src.trim()) await eng.runCell(src, settings, { isolated: typeof c !== "string" && !!c.isolated });
          }
          seeded = key;
        }
        const out = await eng.runCell(expression, settings);
        if (DEFINES.test(expression)) seeded = null; // do not leak definitions into the next evaluation
        return out;
      })();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          cancel();
          reject(new Error(`La evaluación tardó más de ${Math.round(timeoutMs / 1000)} s y se canceló.`));
        }, timeoutMs);
      });
      try {
        return await Promise.race([job, limit]);
      } finally {
        clearTimeout(timer);
        job.catch(() => {}); // a cancelled job rejects after the race is settled
      }
    },
  };
}
