import { tick } from "svelte";

export const ui = $state({
  focusId: null as string | null,
  focusTick: 0,
  selectedId: null as string | null,
  /** true while the sheet is being prepared/printed to PDF (markdown cells render, never edit). */
  printing: false,
  /** Cell briefly highlighted after the assistant inserted it. */
  flashId: null as string | null,
  /** A slow operation in progress (opening, saving, exporting): shown as a loader. */
  busy: null as { label: string; blocking: boolean } | null,
});

let busyId = 0;
/** Runs `fn` while showing a loader (it appears only if the wait lasts; see `.delayed`). */
export async function withBusy<T>(label: string, fn: () => Promise<T>, blocking = false): Promise<T> {
  const id = ++busyId;
  ui.busy = { label, blocking };
  try {
    return await fn();
  } finally {
    if (busyId === id) ui.busy = null;
  }
}
/** Starts a loader that the caller ends with the returned function. */
export function startBusy(label: string, blocking = false): () => void {
  const id = ++busyId;
  ui.busy = { label, blocking };
  return () => {
    if (busyId === id) ui.busy = null;
  };
}

export function requestFocus(id: string | null) {
  ui.focusId = id;
  ui.focusTick++;
}

/** Smoothly scrolls a cell into view once the DOM has been updated. */
export function scrollToCell(id: string, block: ScrollLogicalPosition) {
  tick().then(() => {
    if (typeof document === "undefined") return; // tests
    document.querySelector(`[data-cell-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block, behavior: "smooth" });
  });
}

export interface Toast {
  id: number;
  kind: "error" | "info" | "success";
  text: string;
  /** Optional button ("Deshacer"); clicking it runs `run` and dismisses the toast. */
  action?: { label: string; run: () => void };
}

export const toasts = $state<Toast[]>([]);
let nextToast = 1;

export function showToast(text: string, kind: Toast["kind"] = "info", ms = 5000, action?: Toast["action"]) {
  const id = nextToast++;
  toasts.push({ id, kind, text, action });
  setTimeout(() => dismissToast(id), ms);
}

export function dismissToast(id: number) {
  const i = toasts.findIndex((t) => t.id === id);
  if (i >= 0) toasts.splice(i, 1);
}

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Latest `memory-usage` event from Rust (null until the first one arrives). */
export const mem = $state({ currentMb: null as number | null, limitMb: null as number | null });

let memWarned = false;
/** One warning at >=85% of the limit; re-armed only after dropping below 75%. */
export function onMemoryUsage(currentMb: number, limitMb: number | null) {
  mem.currentMb = currentMb;
  mem.limitMb = limitMb;
  if (!limitMb) {
    memWarned = false;
    return;
  }
  const r = currentMb / limitMb;
  if (r >= 0.85 && !memWarned) {
    memWarned = true;
    showToast("La memoria está al 85% del límite. Guarda tu trabajo.", "error", 8000);
  } else if (r < 0.75) memWarned = false;
}

let flashTimer: ReturnType<typeof setTimeout> | undefined;
export function flashCell(id: string, ms = 1800) {
  ui.flashId = id;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (ui.flashId = null), ms);
}
