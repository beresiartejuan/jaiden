import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({
  sampleFunction: vi.fn(),
  sampleSurface: vi.fn(),
  integrateNumeric: vi.fn(),
}));

import { DEFAULT_SETTINGS, type Settings } from "../types";
import { createLocalEngine as createEngine } from "./local";
import { LINALG_NAMES, matchLinalg } from "./linalg";

const engine = createEngine();
const S: Settings = { ...DEFAULT_SETTINGS };
const one = async (src: string, s: Settings = S) => (await engine.runCell(src, s)).items[0] as any;

beforeEach(() => engine.reset());

const set = (r: any) => (r.text as string).replace(/[{}]/g, "").split(", ").sort();

describe("registration", () => {
  it("exports the names and matches whole-line calls", () => {
    expect([...LINALG_NAMES]).toEqual(["charpoly", "eigenvalues", "eigenvectors"]);
    expect(matchLinalg("eigenvalues(matrix([1,0],[0,1]))")?.name).toBe("eigenvalues");
    expect(matchLinalg("2*eigenvalues(A)")).toBeNull();
  });
});

describe("charpoly", () => {
  it("numeric matrix, default and chosen variable", async () => {
    expect((await one("charpoly(matrix([1,2],[3,4]))")).text).toBe("-2-5*lambda+lambda^2");
    expect((await one("charpoly(matrix([1,2],[3,4]), t)")).text).toBe("-2-5*t+t^2");
  });
  it("symbolic matrix and a matrix stored in a variable", async () => {
    expect((await one("charpoly(matrix([a,b],[b,a]), x)")).text).toBe("a^2-2*a*x+x^2-b^2");
    const r = (await engine.runCell("A = matrix([2,0],[0,3])\ncharpoly(A, x)", S)).items[1] as any;
    expect(r.text).toBe("6-5*x+x^2");
  });
  it("avoids a variable the user already defined", async () => {
    const r = (await engine.runCell("lambda = 5\ncharpoly(matrix([1,2],[3,4]))", S)).items[1] as any;
    expect(r.text).toBe("-2-5*x+x^2");
  });
});

describe("eigenvalues", () => {
  it("symmetric 2x2", async () => {
    const r = await one("eigenvalues(matrix([2,1],[1,2]))");
    expect(r.text).toBe("{1, 3}");
    expect(r.note).toBeUndefined();
  });
  it("accepts a list of lists", async () => {
    expect((await one("eigenvalues([[2,1],[1,2]])")).text).toBe("{1, 3}");
  });
  it("complex eigenvalues, exact", async () => {
    const r = await one("eigenvalues(matrix([0,-1],[1,0]))");
    expect(set(r)).toEqual(["-i", "i"]);
    expect(r.note).toBeUndefined();
  });
  it("repeated eigenvalue reports its multiplicity", async () => {
    const r = await one("eigenvalues(matrix([2,1],[0,2]))");
    expect(r.text).toBe("{2 (x2)}");
    expect(r.latex).toContain("\\times 2");
  });
  it("irrational roots stay exact", async () => {
    const r = await one("eigenvalues(matrix([2,1,0],[1,2,1],[0,1,2]))");
    expect(r.text).toBe("{-2^(1/2)+2, 2, 2^(1/2)+2}");
    expect(r.decimal).toContain("3.41421356");
    expect(r.note).toBeUndefined();
  });
  it("symbolic matrix", async () => {
    const r = await one("eigenvalues(matrix([a,b],[b,a]))");
    expect(set(r)).toEqual(["a+b", "a-b"].sort());
    expect(r.note).toMatch(/genérico/);
  });
  it("numeric 4x4 is approximate and flagged", async () => {
    const r = await one("eigenvalues(matrix([4,1,2,3],[1,3,0,1],[2,0,5,2],[3,1,2,6]))");
    const vals = set(r).map(Number).sort((x, y) => x - y);
    const want = [1.612903036, 2.52072194467, 3.85858781331, 10.007787206];
    vals.forEach((v, k) => expect(v).toBeCloseTo(want[k], 5));
    expect(r.note).toMatch(/aproximad/);
  });
  it("irreducible cubic falls back to numeric (trigonometric exact form is unreadable)", async () => {
    const r = await one("eigenvalues(matrix([1,2,3],[4,5,6],[7,8,10]))");
    expect(r.note).toMatch(/aproximad/);
    expect(Number(set(r)[2])).toBeCloseTo(16.7074933161, 6);
  });
  it("reports a trace-consistent result", async () => {
    const r = await one("eigenvalues(matrix([1,2,3],[4,5,6],[7,8,10]))");
    expect(set(r).map(Number).reduce((a, b) => a + b, 0)).toBeCloseTo(16, 6);
  });
});

describe("eigenvectors", () => {
  it("exact basis for each eigenvalue", async () => {
    const r = await one("eigenvectors(matrix([2,1],[1,2]))");
    expect(r.text).toBe("1: [-1, 1]; 3: [1, 1]");
    expect(r.note).toBeUndefined();
    expect(r.latex).toContain("pmatrix");
  });
  it("complex eigenvectors, exact", async () => {
    const r = await one("eigenvectors(matrix([0,-1],[1,0]))");
    expect(r.text).toBe("-i: [-i, 1]; i: [i, 1]");
  });
  it("defective matrix: one vector for the double eigenvalue", async () => {
    const r = await one("eigenvectors(matrix([2,1],[0,2]))");
    expect(r.text).toBe("2: [1, 0]");
    expect(r.latex).toContain("\\times 2");
  });
  it("non-defective repeated eigenvalue: full eigenspace", async () => {
    const r = await one("eigenvectors(matrix([1,1,0],[0,1,0],[0,0,1]))");
    expect(r.text).toBe("1: [1, 0, 0], [0, 0, 1]");
  });
  it("irrational eigenvalues: exact values, approximate vectors that satisfy Av = λv", async () => {
    const r = await one("eigenvectors(matrix([2,1,0],[1,2,1],[0,1,2]))");
    expect(r.note).toMatch(/autovalores son exactos/);
    const m = /^2: \[-1, 0, 1\]/.test(r.text.split("; ")[1]);
    expect(m).toBe(true);
    const v = /\[(.*?)\]/.exec(r.text.split("; ")[2])![1].split(", ").map(Number);
    const lam = 2 + Math.SQRT2;
    const A = [[2, 1, 0], [1, 2, 1], [0, 1, 2]];
    A.forEach((row, i) => expect(row.reduce((s, a, j) => s + a * v[j], 0)).toBeCloseTo(lam * v[i], 5));
  });
  it("numeric 4x4: unit-norm vectors with A v = λ v", async () => {
    const A = [[4, 1, 2, 3], [1, 3, 0, 1], [2, 0, 5, 2], [3, 1, 2, 6]];
    const r = await one("eigenvectors(matrix([4,1,2,3],[1,3,0,1],[2,0,5,2],[3,1,2,6]))");
    expect(r.note).toMatch(/aproximad/);
    const parts = (r.text as string).split("; ");
    expect(parts).toHaveLength(4);
    for (const p of parts) {
      const [lamS, vecS] = p.split(": ");
      const lam = Number(lamS);
      const v = vecS.slice(1, -1).split(", ").map(Number);
      expect(Math.hypot(...v)).toBeCloseTo(1, 4);
      A.forEach((row, i) => expect(row.reduce((s, a, j) => s + a * v[j], 0)).toBeCloseTo(lam * v[i], 4));
    }
  });
  it("symbolic matrix", async () => {
    const r = await one("eigenvectors(matrix([a,b],[b,a]))");
    expect(r.text).toBe("a+b: [1, 1]; a-b: [-1, 1]");
    expect(r.note).toMatch(/genérico/);
  });
  it("complex eigenvalues of a rotation-like 3x3", async () => {
    const r = await one("eigenvectors(matrix([0,0,1],[1,0,0],[0,1,0]))");
    expect(r.text.split("; ")).toHaveLength(3);
    expect(r.note).toBeUndefined();
  });
});

describe("errors", () => {
  it("non-square, non-matrix and wrong arity", async () => {
    expect((await one("eigenvalues(matrix([1,2,3],[4,5,6]))")).message).toMatch(/cuadrada.*2×3/);
    expect((await one("eigenvectors(5)")).message).toMatch(/no es una matriz/);
    expect((await one("eigenvalues([1,2])")).message).toMatch(/no tiene filas/);
    expect((await one("eigenvalues()")).kind).toBe("error");
    expect((await one("eigenvalues(matrix([1,0],[0,1]), 2)")).message).toMatch(/Uso/);
    expect((await one("charpoly(matrix([a,b],[b,a]), a)")).message).toMatch(/ya aparece/);
  });
  it("is not silently turned into a product when nested", async () => {
    const r = await one("x = eigenvalues(matrix([1,2],[3,4]))");
    expect(r.kind).toBe("error");
    expect(r.message).toMatch(/instrucción independiente/);
    expect((await one("2*charpoly(matrix([1,2],[3,4]))")).kind).toBe("error");
  });
  it("symbolic matrix whose roots Nerdamer cannot give is an error, not a guess", async () => {
    const r = await one("eigenvalues(matrix([a,b,c,d,e],[1,2,3,4,5],[f,g,h,k,l],[1,0,1,0,1],[m,n,o,p,q]))");
    expect(r.kind).toBe("error");
  });
});
