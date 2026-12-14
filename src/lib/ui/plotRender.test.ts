import { describe, expect, it } from "vitest";
import { MAX_SPAN, MIN_SPAN_REL, clipSegmentY, normalizeRange, viewYRange, zoomRange, type PlotView } from "./plotRender";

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
