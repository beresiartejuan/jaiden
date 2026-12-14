// Entry point of the engine Web Worker: owns nerdamer and runs the cells (see workerCore.ts).
import type { FromWorker, ToWorker } from "./protocol";
import { createWorkerCore } from "./workerCore";

// Typed by hand: the project compiles with the DOM lib, which clashes with "webworker".
const scope = self as unknown as {
  postMessage(m: FromWorker): void;
  onmessage: ((ev: MessageEvent<ToWorker>) => void) | null;
};
const onMessage = createWorkerCore((m) => scope.postMessage(m));
scope.onmessage = (ev) => onMessage(ev.data);
