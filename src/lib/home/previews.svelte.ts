// Lazy sheet previews for the home screen, cached in memory by (path, modification time).
import { sheetPreview, type SheetPreview } from "../api";

export const previews = $state<Record<string, SheetPreview | undefined>>({});
const inflight = new Map<string, Promise<void>>();
const checkedAt = new Map<string, number>();

/** Revalidate a cached preview at most this often (the Rust call is cheap but not free). */
const FRESH_MS = 1500;

/**
 * Loads the preview of `path`. A cached one is shown immediately and only replaced when the file's
 * modification time (or existence) changed, so cards don't flicker when the home screen reopens.
 */
export function loadPreview(path: string): Promise<void> {
  const last = checkedAt.get(path) ?? 0;
  if (previews[path] && Date.now() - last < FRESH_MS) return Promise.resolve();
  const running = inflight.get(path);
  if (running) return running;
  const p = sheetPreview(path)
    .then((r) => {
      const old = previews[path];
      if (!old || old.modifiedMs !== r.modifiedMs || old.exists !== r.exists || old.error !== r.error) previews[path] = r;
      checkedAt.set(path, Date.now());
    })
    .catch(() => {
      // Outside Tauri / IPC failure: leave the card without preview.
    })
    .finally(() => inflight.delete(path));
  inflight.set(path, p);
  return p;
}

export function forgetPreview(path: string) {
  delete previews[path];
  checkedAt.delete(path);
}
