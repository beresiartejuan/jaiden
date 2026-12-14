import { describe, expect, it } from "vitest";
import { buildMesh, gridLineIndices, combinedRange, gradientColor, niceTicks, quantile, robustRange } from "./plot3d";

describe("robustRange", () => {
  it("keeps the true extremes of a smooth surface", () => {
    const zs = Array.from({ length: 1000 }, (_, i) => (i / 999) ** 2 * 200);
    const [a, b] = robustRange(zs)!;
    expect(a).toBe(0);
    expect(b).toBeCloseTo(200, 6);
  });
  it("clips 1/x-type spikes", () => {
    const zs: (number | null)[] = Array.from({ length: 1000 }, (_, i) => Math.sin(i / 50));
    zs[10] = 1e9;
    zs[500] = -1e9;
    zs[3] = null;
    const [a, b] = robustRange(zs)!;
    expect(b).toBeLessThan(10);
    expect(a).toBeGreaterThan(-10);
  });
  it("handles constants and empty data", () => {
    const r = robustRange([2, 2, 2])!;
    expect(r[1]).toBeGreaterThan(r[0]);
    expect(robustRange([0, 0])![1]).toBeGreaterThan(0);
    expect(robustRange([null, NaN])).toBeNull();
    expect(combinedRange([{ zs: [null] }])).toEqual([-1, 1]);
  });
  it("quantile interpolates", () => {
    expect(quantile([0, 10], 0.5)).toBe(5);
    expect(quantile([1, 2, 3], 1)).toBe(3);
  });
});

describe("buildMesh", () => {
  const xs = [0, 1, 2];
  const ys = [0, 1];
  const r = { x: [0, 2] as [number, number], y: [0, 1] as [number, number], z: [0, 5] as [number, number] };
  it("makes two triangles per cell and maps coordinates into the box", () => {
    const m = buildMesh({ xs, ys, zs: [0, 1, 2, 3, 4, 5] }, r);
    expect(m.indices.length).toBe(2 * 2 * 3);
    expect(Array.from(m.positions.slice(0, 3))).toEqual([-1, 0, -1]);
    expect(m.positions[3 * 5]).toBe(1); // x of last vertex
    expect(m.positions[3 * 5 + 2]).toBe(1); // z (data y)
    expect(m.heights[5]).toBe(1);
  });
  it("skips triangles touching null or out-of-range vertices", () => {
    const m = buildMesh({ xs, ys, zs: [0, null, 2, 3, 4, 99] }, r);
    const used = new Set(m.indices);
    expect(used.has(1)).toBe(false);
    expect(used.has(5)).toBe(false);
    expect(m.indices.length).toBeLessThan(12);
  });
  it("all-null surface has no triangles", () => {
    expect(buildMesh({ xs, ys, zs: new Array(6).fill(null) }, r).indices.length).toBe(0);
  });
});

describe("gridLineIndices", () => {
  it("drops segments that touch holes", () => {
    const valid = new Uint8Array([1, 1, 1, 1, 0, 1]); // 3 x 2
    const l = Array.from(gridLineIndices(3, 2, valid));
    expect(l).not.toContain(4);
    expect(l).toEqual([0, 1, 1, 2, 0, 3, 2, 5]);
  });
});

describe("ticks and colors", () => {
  it("niceTicks", () => {
    expect(niceTicks(-10, 10, 5)).toEqual([-10, -5, 0, 5, 10]);
    expect(niceTicks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(niceTicks(3, 3)).toEqual([3]);
  });
  it("gradientColor hits stops and clamps", () => {
    const stops = ["#000000", "#ffffff"];
    expect(gradientColor(0, stops)).toEqual([0, 0, 0]);
    expect(gradientColor(1, stops)).toEqual([1, 1, 1]);
    expect(gradientColor(5, stops)).toEqual([1, 1, 1]);
    expect(gradientColor(0.5, stops)[0]).toBeCloseTo(0.5, 2);
  });
});
