import { describe, expect, it } from "vitest";
import {
  MAX_SPAN,
  MIN_SPAN_REL,
  clipSegmentY,
  decimateColumns,
  fitY,
  lowerBound,
  normalizeRange,
  selectKth,
  viewYRange,
  zoomRange,
  type PlotView,
} from "./plotRender";

describe("normalizeRange", () => {
  it("orders the bounds", () => {
    expect(normalizeRange(5, -5)).toEqual([-5, 5]);
  });

  it("rejects non-finite bounds", () => {
    expect(normalizeRange(NaN, 1)).toBeNull();
    expect(normalizeRange(0, Infinity)).toBeNull();
  });

  it("widens a zero span to the relative minimum, centred on the value", () => {
    const [lo, hi] = normalizeRange(2, 2) as [number, number];
    expect((hi - lo) / (MIN_SPAN_REL * 2)).toBeCloseTo(1, 3);
    expect((lo + hi) / 2).toBeCloseTo(2, 12);
    expect(lo).toBeLessThan(hi);
  });

  it("uses an absolute floor scale of 1 near zero", () => {
    const [lo, hi] = normalizeRange(0, 0) as [number, number];
    expect((hi - lo) / MIN_SPAN_REL).toBeCloseTo(1, 3);
  });

  it("caps the span at MAX_SPAN, centred", () => {
    const [lo, hi] = normalizeRange(-1e20, 1e20) as [number, number];
    expect(hi - lo).toBe(MAX_SPAN);
    expect((lo + hi) / 2).toBeCloseTo(0, 6);
  });

  it("keeps ordinary ranges untouched", () => {
    expect(normalizeRange(-3, 7)).toEqual([-3, 7]);
  });
});

describe("zoomRange", () => {
  it("keeps the value under the anchor fixed", () => {
    const [lo, hi] = zoomRange(-10, 10, 0.25, 0.5); // anchor at -5
    expect(lo + 0.25 * (hi - lo)).toBeCloseTo(-5, 12);
    expect(hi - lo).toBeCloseTo(10, 12);
  });

  it("scales the span by the factor", () => {
    const [lo, hi] = zoomRange(0, 4, 0.5, 2);
    expect(hi - lo).toBeCloseTo(8, 12);
    expect(lo + 0.5 * (hi - lo)).toBeCloseTo(2, 12);
  });

  it("clamps the frac to [0, 1]", () => {
    expect(zoomRange(0, 1, -3, 0.5)).toEqual(zoomRange(0, 1, 0, 0.5));
    expect(zoomRange(0, 1, 7, 0.5)).toEqual(zoomRange(0, 1, 1, 0.5));
  });

  it("never narrows below the relative minimum span", () => {
    const [lo, hi] = zoomRange(1000, 1000 + 1e-9, 0.5, 1e-30);
    expect(hi - lo).toBeGreaterThan(MIN_SPAN_REL * 1000 * 0.999);
    expect(Number.isFinite(lo) && Number.isFinite(hi)).toBe(true);
  });

  it("never widens above MAX_SPAN", () => {
    const [lo, hi] = zoomRange(-1e11, 1e11, 0.5, 1e6);
    expect(hi - lo).toBeCloseTo(MAX_SPAN, 0);
  });

  it("leaves the range unchanged for NaN input", () => {
    expect(zoomRange(0, 1, NaN, 0.5)).toEqual([0, 1]);
    expect(zoomRange(0, 1, 0.5, NaN)).toEqual([0, 1]);
    expect(zoomRange(0, 1, 0.5, 0)).toEqual([0, 1]);
    expect(zoomRange(NaN, 1, 0.5, 0.5)).toEqual([NaN, 1]);
  });
});

function view(extra: Partial<PlotView> = {}): PlotView {
  return {
    x0: 0,
    x1: 1,
    data: [{ xs: [0, 0.5, 1], ys: [2, 4, 6] }],
    ...extra,
  };
}

describe("viewYRange", () => {
  it("fits the data when yAuto is not set", () => {
    const [lo, hi] = viewYRange(view());
    expect(lo).toBeLessThan(2);
    expect(hi).toBeGreaterThan(6);
  });

  it("uses the manual range when yAuto is false", () => {
    expect(viewYRange(view({ yAuto: false, yMin: -1, yMax: 1 }))).toEqual([-1, 1]);
  });

  it("orders a reversed manual range", () => {
    expect(viewYRange(view({ yAuto: false, yMin: 1, yMax: -1 }))).toEqual([-1, 1]);
  });

  it("falls back to the fitted range when the manual range is not finite", () => {
    expect(viewYRange(view({ yAuto: false, yMin: NaN, yMax: 1 }))).toEqual(viewYRange(view()));
  });
});

describe("clipSegmentY", () => {
  it("returns a segment inside the band unchanged", () => {
    expect(clipSegmentY(0, 10, 5, 20, 0, 100)).toEqual([0, 10, 5, 20]);
  });

  it("drops a segment entirely above or below the band", () => {
    expect(clipSegmentY(0, -5, 5, -10, 0, 100)).toBeNull();
    expect(clipSegmentY(0, 200, 5, 300, 0, 100)).toBeNull();
  });

  it("clips a segment leaving the band at the band edges", () => {
    // From (0, 50) to (10, 150) crosses hi=100 at x=5.
    const c = clipSegmentY(0, 50, 10, 150, 0, 100) as number[];
    expect(c[0]).toBeCloseTo(0);
    expect(c[1]).toBeCloseTo(50);
    expect(c[2]).toBeCloseTo(5);
    expect(c[3]).toBeCloseTo(100);
  });

  it("clips a segment entering from far below", () => {
    // From (0, -1000) to (10, 50) crosses y=0 at x = 10 * 1000 / 1050.
    const c = clipSegmentY(0, -1000, 10, 50, 0, 100) as number[];
    expect(c[0]).toBeCloseTo(1000 / 105, 6);
    expect(c[1]).toBeCloseTo(0, 6);
    expect(c[2]).toBe(10);
    expect(c[3]).toBe(50);
  });
});

/** Deterministic pseudo-random numbers for the property tests. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

describe("selectKth", () => {
  it("returns the k-th value of the sorted array, for any k and with repeats", () => {
    const r = rng(7);
    for (const len of [1, 2, 3, 10, 101, 1000]) {
      const src = Array.from({ length: len }, () => Math.round(r() * 50) - 25);
      const sorted = [...src].sort((a, b) => a - b);
      for (const k of [0, len >> 1, len - 1, Math.floor(r() * len)]) {
        expect(selectKth(Float64Array.from(src), k)).toBe(sorted[k]);
      }
    }
  });
});

describe("fitY", () => {
  /** The former implementation (full sort), as the reference. */
  function reference(data: { xs: number[]; ys: (number | null)[] }[], x0: number, x1: number): [number, number] {
    const vals: number[] = [];
    for (const d of data)
      d.xs.forEach((x, i) => {
        const y = d.ys[i];
        if (x >= x0 && x <= x1 && y != null && isFinite(y)) vals.push(y);
      });
    if (!vals.length) return [-1, 1];
    vals.sort((a, b) => a - b);
    const n = vals.length;
    const q = (p: number) => vals[Math.min(n - 1, Math.max(0, Math.round(p * (n - 1))))];
    let lo = vals[0];
    let hi = vals[n - 1];
    if (n >= 20) {
      const spread = q(0.98) - q(0.02);
      lo = Math.max(lo, q(0.02) - 0.5 * spread);
      hi = Math.min(hi, q(0.98) + 0.5 * spread);
    }
    if (hi - lo < 1e-12 * Math.max(1, Math.abs(hi))) {
      const p = Math.max(Math.abs(hi) * 0.1, 1);
      lo -= p;
      hi += p;
    }
    const pad = (hi - lo) * 0.05;
    return [lo - pad, hi + pad];
  }

  it("matches a full-sort fit, with outliers, gaps and a partial window", () => {
    const r = rng(3);
    const xs = Array.from({ length: 3000 }, (_, i) => i / 100 - 15);
    const ys = xs.map((x) => (r() < 0.02 ? null : r() < 0.01 ? 1e9 * (r() - 0.5) : Math.sin(1 / x)));
    const other = { xs: xs.slice(0, 500), ys: xs.slice(0, 500).map((x) => x * x) };
    for (const [a, b] of [[-15, 15], [-1, 2], [-14.9, -14.5], [3, 3.05], [100, 200]]) {
      expect(fitY([{ xs, ys }, other], a, b)).toEqual(reference([{ xs, ys }, other], a, b));
    }
  });
});

describe("lowerBound", () => {
  it("finds the first index not below x", () => {
    const xs = [0, 1, 1, 2, 5];
    expect(lowerBound(xs, -1)).toBe(0);
    expect(lowerBound(xs, 1)).toBe(1);
    expect(lowerBound(xs, 1.5)).toBe(3);
    expect(lowerBound(xs, 9)).toBe(5);
    expect(lowerBound([], 0)).toBe(0);
  });
});

describe("decimateColumns", () => {
  const out = (l: ReturnType<typeof decimateColumns>) =>
    Array.from({ length: l.n }, (_, i) => [l.xs[i], l.ys[i]]);

  it("leaves columns with at most four points untouched", () => {
    const xs = [0.1, 0.5, 0.9, 1.2, 1.4, 2.5];
    const ys = [5, 1, 9, 3, 4, 0];
    const l = decimateColumns(xs, ys, 1, 100);
    expect(out(l)).toEqual(xs.map((x, i) => [x, ys[i]]));
    expect(l.bands).toEqual([]);
  });

  it("keeps first, lowest, highest and last of a monotonic dense column, in order", () => {
    const xs = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 1.5];
    const ys = [10, 20, 30, 40, 50, 60, 70, 80]; // increasing: first is the lowest, last the highest
    expect(out(decimateColumns(xs, ys, 1, 2))).toEqual([[0, 10], [0.6, 70], [1.5, 80]]);
    const ys2 = [30, 5, 1, 2, 60, 40, 35, 80]; // down to a minimum, up to a maximum, down
    expect(out(decimateColumns(xs, ys2, 1, 100))).toEqual([[0, 30], [0.2, 1], [0.4, 60], [0.6, 35], [1.5, 80]]);
  });

  it("keeps every point of a column that leaves the visible band", () => {
    const xs = [0, 0.1, 0.2, 0.3, 0.4, 0.5];
    const ys = [-1e9, -1e6, -1e3, 10, 20, 30];
    expect(decimateColumns(xs, ys, 1, 2, -100, 400).n).toBe(6);
    expect(decimateColumns(xs, ys, 1, 2).n).toBe(2);
  });

  it("keeps breaks, collapsed to one", () => {
    const l = decimateColumns([0, 1, 2, 3, 4], [1, NaN, NaN, 2, 3], 1, 2);
    const o = out(l);
    expect(o.length).toBe(4);
    expect(o[0]).toEqual([0, 1]);
    expect(Number.isNaN(o[1][1])).toBe(true);
    expect(o.slice(2)).toEqual([[3, 2], [4, 3]]);
  });

  it("turns columns that oscillate into a filled band joined to the line", () => {
    // Left: a straight line; middle: three columns oscillating between 0 and 100; right: line.
    const xs: number[] = [0.5, 1.5];
    const ys: number[] = [50, 50];
    for (let c = 2; c < 5; c++) for (let k = 0; k < 10; k++) xs.push(c + k / 10), ys.push(k % 2 ? 100 - c : c);
    xs.push(5.5, 6.5);
    ys.push(50, 50);
    const l = decimateColumns(xs, ys, 1, 2);
    expect(l.crowded).toBe(3);
    // Each column also covers the segment arriving from the previous column.
    expect(l.bands).toEqual([{ left: 2, top: [2, 3, 4], bot: [98, 98, 97] }]);
    const o = out(l);
    // Line up to the band's first point, a break, then from the band's last point onwards.
    expect(o.slice(0, 3)).toEqual([[0.5, 50], [1.5, 50], [2, 2]]);
    expect(Number.isNaN(o[3][1])).toBe(true);
    expect(o.slice(4)).toEqual([[4.9, 100 - 4], [5.5, 50], [6.5, 50]]);
  });

  it("bands a zigzag with only a few points per column", () => {
    const xs = Array.from({ length: 40 }, (_, i) => i / 2);
    const l = decimateColumns(xs, xs.map((_, i) => (i % 2 ? 100 : 0)), 1, 2);
    expect(l.crowded).toBe(20);
    expect(l.bands.length).toBe(1);
    expect(l.n).toBeLessThan(5);
  });

  it("bridges a break inside an oscillating stretch, but not a break after it", () => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let c = 0; c < 4; c++) {
      for (let k = 0; k < 6; k++) xs.push(c + k / 6), ys.push(k % 2 ? 100 : 0);
      if (c === 1) xs.push(1.95), ys.push(NaN);
    }
    xs.push(4.5, 5, 6, 7, 8);
    ys.push(NaN, 50, 50, 50, 50);
    const l = decimateColumns(xs, ys, 1, 2);
    expect(l.bands.length).toBe(1);
    expect(l.bands[0].top.length).toBe(4);
    // After the band: its last point alone, then the line after the real break.
    const o = Array.from({ length: l.n }, (_, i) => [l.xs[i], l.ys[i]]);
    expect(o.slice(-4)).toEqual([[5, 50], [6, 50], [7, 50], [8, 50]]);
    expect(Number.isNaN(o[o.length - 5][1])).toBe(true);
  });

  it("does not band small wiggles or monotonic steep columns", () => {
    const xs = Array.from({ length: 20 }, (_, i) => i / 10);
    const wiggle = decimateColumns(xs, xs.map((_, i) => (i % 2 ? 0.5 : 0)), 1, 2);
    expect(wiggle.bands).toEqual([]);
    const steep = decimateColumns(xs, xs.map((x) => x * 1000), 1, 2);
    expect(steep.bands).toEqual([]);
  });
});
