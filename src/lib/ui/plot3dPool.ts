// Bounded set of 3D plots that own a live WebGL context (least recently used evicted first).
// Each WebGLRenderer holds a GPU context and browsers/WebKitGTK keep only ~8-16 alive, dropping the
// oldest ("too many active WebGL contexts"), so a sheet with many 3D plots would break. Plots near the
// viewport acquire a slot; when over capacity the oldest one is told to release (it keeps a PNG snapshot).

export const MAX_LIVE_3D = 6;

interface Entry {
  id: string;
  evict: () => void;
}

let order: Entry[] = [];

/** Claims a live slot for `id` (most recently used). May evict others. */
export function acquireLive(id: string, evict: () => void, max = MAX_LIVE_3D): void {
  order = order.filter((e) => e.id !== id);
  order.push({ id, evict });
  while (order.length > max) {
    const victim = order.shift()!;
    victim.evict();
  }
}

/** Marks `id` as recently used (e.g. on interaction). */
export function touchLive(id: string): void {
  const i = order.findIndex((e) => e.id === id);
  if (i >= 0 && i !== order.length - 1) order.push(order.splice(i, 1)[0]);
}

export function releaseLive(id: string): void {
  order = order.filter((e) => e.id !== id);
}

export function liveCount(): number {
  return order.length;
}
