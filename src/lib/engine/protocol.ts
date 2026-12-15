// Messages between the main thread (workerEngine.ts) and the engine Web Worker (workerCore.ts).
import type { CellOutput, RunOptions, Settings } from "../types";
import type { Completion } from "./completions";
import type { RustBackend } from "./runner";

/** Rust calls the worker cannot make itself (Tauri `invoke` only exists on the main thread). */
export type RustMethod = keyof RustBackend;

/** Main thread → worker. */
export type ToWorker =
  | { type: "run"; id: number; source: string; settings: Settings; isolated?: boolean; params?: RunOptions["params"] }
  | { type: "reset" }
  | { type: "rpc-result"; id: number; ok: true; value: unknown }
  | { type: "rpc-result"; id: number; ok: false; error: string };

/** Worker → main thread. */
export type FromWorker =
  | { type: "result"; id: number; output: CellOutput; completions: Completion[] }
  /** runCell threw (a bug: cell errors normally become `error` items). */
  | { type: "failed"; id: number; error: string }
  | { type: "completions"; completions: Completion[] }
  | { type: "rpc"; id: number; method: RustMethod; args: unknown };
