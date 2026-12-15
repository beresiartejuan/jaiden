// Worker-side message handling, independent of the `self` global so it can be tested in-thread.
//
// - "run" and "reset" are processed strictly in order (a run that awaits Rust must finish before
//   the next message touches nerdamer's global state).
// - "rpc-result" answers a pending Rust call and is handled immediately (it is what unblocks the
//   run in progress).
import type { FromWorker, RustMethod, ToWorker } from "./protocol";
import { createRunner, type Runner, type RustBackend } from "./runner";

/** RPC client: each Rust call becomes an `rpc` message; the main thread answers with `rpc-result`. */
export function createRpcClient(post: (m: FromWorker) => void) {
  let nextId = 1;
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  function call(method: RustMethod, args: unknown): Promise<never> {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      post({ type: "rpc", id, method, args });
    });
  }

  const backend: RustBackend = {
    sampleFunction: (args) => call("sampleFunction", args),
    sampleSurface: (args) => call("sampleSurface", args),
    integrateNumeric: (args) => call("integrateNumeric", args),
  };

  function handleResult(m: Extract<ToWorker, { type: "rpc-result" }>) {
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    if (m.ok) p.resolve(m.value);
    else p.reject(new Error(m.error));
  }

  return { backend, handleResult, pendingCount: () => pending.size };
}

/** Returns the `onmessage` handler of the worker. `post` sends a message to the main thread. */
export function createWorkerCore(post: (m: FromWorker) => void, makeRunner: (b: RustBackend) => Runner = createRunner) {
  const rpc = createRpcClient(post);
  const runner = makeRunner(rpc.backend);
  let chain: Promise<void> = Promise.resolve();

  async function handle(m: ToWorker) {
    if (m.type === "reset") {
      runner.reset();
      post({ type: "completions", completions: runner.completions() });
    } else if (m.type === "run") {
      try {
        const output = await runner.runCell(m.source, m.settings, { isolated: m.isolated, params: m.params });
        post({ type: "result", id: m.id, output, completions: runner.completions() });
      } catch (e) {
        post({ type: "failed", id: m.id, error: e instanceof Error ? e.message : String(e) });
      }
    }
  }

  return function onMessage(m: ToWorker) {
    if (m.type === "rpc-result") rpc.handleResult(m);
    else chain = chain.then(() => handle(m));
  };
}
