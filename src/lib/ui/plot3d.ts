// Pure helpers for 3D surface plots (no three.js here, so they are unit-testable).
import type { OutputItem } from "../types";

export type Plot3DItem = Extract<OutputItem, { kind: "plot3d" }>;
export type Surface = Plot3DItem["series"][number];

/** Half-size of the box in x and y (world units); z spans [0, BOX_H]. */
export const BOX_HALF = 1;
export const BOX_H = 1.2;

/** Value at quantile `q` (0..1) of an ascending-sorted array (nearest rank, interpolated). */
export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const pos = Math.min(1, Math.max(0, q)) * (sorted.length - 1);
  const i = Math.floor(pos);
  const f = pos - i;
  return i + 1 < sorted.length ? sorted[i] * (1 - f) + sorted[i + 1] * f : sorted[i];
}

/**
 * Visible z range with outlier clipping: percentiles [lo, hi] of the finite values, widened by
 * `margin` x their span on each side (so a plain paraboloid keeps its true extremes) and never
 * beyond the real min/max. Spikes like 1/x end up outside and are cut. Returns null if no data.
 */
export function robustRange(
  zs: ArrayLike<number | null>,
  lo = 0.02,
  hi = 0.98,
  margin = 0.5,
): [number, number] | null {
  const v: number[] = [];
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    if (z !== null && Number.isFinite(z)) v.push(z as number);
  }
  if (v.length === 0) return null;
  v.sort((a, b) => a - b);
  const min = v[0];
  const max = v[v.length - 1];
  const a = quantile(v, lo);
  const b = quantile(v, hi);
  const span = b - a;
  let r0 = Math.max(min, a - margin * span);
  let r1 = Math.min(max, b + margin * span);
  if (!(r1 > r0)) {
    // Constant (or nearly) surface: use the full range, or open an artificial one.
    r0 = min;
    r1 = max;
    if (!(r1 > r0)) {
      const d = Math.abs(min) > 0 ? Math.abs(min) * 0.5 : 1;
      r0 = min - d;
      r1 = max + d;
    }
  }
  return [r0, r1];
}

/** Combined visible range of several surfaces (each clipped on its own, then united). */
export function combinedRange(series: Pick<Surface, "zs">[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    const r = robustRange(s.zs);
    if (!r) continue;
    lo = Math.min(lo, r[0]);
    hi = Math.max(hi, r[1]);
  }
  return lo <= hi && Number.isFinite(lo) ? [lo, hi] : [-1, 1];
}

export interface MeshData {
  /** xyz per vertex in world coordinates (three.js y-up: data x -> X, data z -> Y, data y -> Z). */
  positions: Float32Array;
  /** Height fraction 0..1 per vertex (for the color gradient). */
  heights: Float32Array;
  /** Triangle indices (only triangles whose three vertices are finite and in range). */
  indices: Uint32Array;
  /** 1 where the vertex is a real point (not a hole). */
  valid: Uint8Array;
}

export interface Ranges {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

const lerp = (v: number, a: number, b: number) => (b > a ? (v - a) / (b - a) : 0.5);

/**
 * Builds the triangle mesh of a surface. zs is row-major (`j * nx + i`). A vertex that is null,
 * non-finite or outside `r.z` makes a hole: every triangle touching it is skipped.
 */
export function buildMesh(s: Pick<Surface, "xs" | "ys" | "zs">, r: Ranges): MeshData {
  const nx = s.xs.length;
  const ny = s.ys.length;
  const n = nx * ny;
  const positions = new Float32Array(n * 3);
  const heights = new Float32Array(n);
  const ok = new Uint8Array(n);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const z = s.zs[k];
      const valid = z !== null && z !== undefined && Number.isFinite(z) && z >= r.z[0] && z <= r.z[1];
      const t = valid ? lerp(z as number, r.z[0], r.z[1]) : 0;
      ok[k] = valid ? 1 : 0;
      heights[k] = t;
      positions[3 * k] = (lerp(s.xs[i], r.x[0], r.x[1]) * 2 - 1) * BOX_HALF;
      positions[3 * k + 1] = t * BOX_H;
      positions[3 * k + 2] = (lerp(s.ys[j], r.y[0], r.y[1]) * 2 - 1) * BOX_HALF;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j + 1 < ny; j++) {
    for (let i = 0; i + 1 < nx; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      if (ok[a] && ok[c] && ok[b]) idx.push(a, c, b);
      if (ok[b] && ok[c] && ok[d]) idx.push(b, c, d);
    }
  }
  return { positions, heights, indices: Uint32Array.from(idx), valid: ok };
}

/** Axis ranges for an item: x/y from the item, z from the clipped data. */
export function itemRanges(item: Pick<Plot3DItem, "xMin" | "xMax" | "yMin" | "yMax" | "series">): Ranges {
  return { x: [item.xMin, item.xMax], y: [item.yMin, item.yMax], z: combinedRange(item.series) };
}

/** "Nice" tick values inside [lo, hi] (about `target` of them). */
export function niceTicks(lo: number, hi: number, target = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / Math.max(1, target - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / mag;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k <= Math.floor(hi / step + 1e-9); k++) {
    out.push(Number((k * step).toPrecision(12)));
  }
  return out;
}

export function formatTick(v: number): string {
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) return Number(v.toPrecision(3)).toExponential().replace("e+", "e");
  return String(Number(v.toPrecision(4)));
}

/** Color stops of the height gradient (low -> high), taken from the app's accent palette. */
export const GRADIENT: Record<"dark" | "light", string[]> = {
  dark: ["#3b2380", "#a877ea", "#56B4E9", "#E69F00"],
  light: ["#3d1f7a", "#7b3cc8", "#2a8fc9", "#d98a00"],
};

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Linear-interpolated gradient color for t in [0, 1] as 0..1 RGB. */
export function gradientColor(t: number, stops: string[]): [number, number, number] {
  const u = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  const f = u - i;
  const a = hex(stops[i]);
  const b = hex(stops[i + 1]);
  return [0, 1, 2].map((k) => (a[k] + (b[k] - a[k]) * f) / 255) as [number, number, number];
}

/** Vertex colors (RGB floats) for the height gradient. */
export function gradientColors(heights: Float32Array, stops: string[]): Float32Array {
  const out = new Float32Array(heights.length * 3);
  for (let k = 0; k < heights.length; k++) {
    const [r, g, b] = gradientColor(heights[k], stops);
    out[3 * k] = r;
    out[3 * k + 1] = g;
    out[3 * k + 2] = b;
  }
  return out;
}

/**
 * Index pairs (for LineSegments) of the grid lines of an nx x ny mesh, keeping about `maxLines`
 * lines per direction. A segment is dropped if either end is a hole.
 */
export function gridLineIndices(nx: number, ny: number, valid: Uint8Array, maxLines = 32): Uint32Array {
  const stepJ = Math.max(1, Math.ceil((ny - 1) / maxLines));
  const stepI = Math.max(1, Math.ceil((nx - 1) / maxLines));
  const out: number[] = [];
  for (let j = 0; j < ny; j += stepJ) {
    for (let i = 0; i + 1 < nx; i++) {
      const a = j * nx + i;
      if (valid[a] && valid[a + 1]) out.push(a, a + 1);
    }
  }
  for (let i = 0; i < nx; i += stepI) {
    for (let j = 0; j + 1 < ny; j++) {
      const a = j * nx + i;
      if (valid[a] && valid[a + nx]) out.push(a, a + nx);
    }
  }
  return Uint32Array.from(out);
}
