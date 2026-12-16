// Complements to Nerdamer: unknown functions and aliases, inequalities, numeric fallbacks.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({
  sampleFunction: vi.fn(),
  sampleSurface: vi.fn(),
  integrateNumeric: vi.fn(async () => ({ value: 0, errorEstimate: 0 })),
}));

import { integrateNumeric } from "../api";
import { DEFAULT_SETTINGS, type Settings } from "../types";
import { findUnknownCall, looksLikeVariable, rewriteAliases, suggestName, type CallContext } from "./calls";
import { matchInequality } from "./inequalities";
import { createLocalEngine } from "./local";
import { estimateLimit, estimateSeries, pointsToInfinity, pointsToward, realPolyRoots } from "./numeric";

const engine = createLocalEngine();
const S: Settings = { ...DEFAULT_SETTINGS };
const run = async (src: string) => (await engine.runCell(src, S)).items as any[];
const one = async (src: string) => (await run(src))[0];
const rust = vi.mocked(integrateNumeric);

beforeEach(() => {
  engine.reset();
  rust.mockReset();
  rust.mockImplementation(async () => ({ value: 0, errorEstimate: 0 }));
});

describe("unknown functions", () => {
  it("rejects a call to a function that does not exist instead of multiplying", async () => {
    for (const src of ["normpdf(0)", "primes(30)", "totient(36)", "foo(2)", "1 + bar(x, 2)"]) {
      const r = await one(src);
      expect(r.kind, src).toBe("error");
      expect(r.message).toMatch(/no existe en Nerdamer ni en Jaiden/);
    }
  });
  it("suggests a close name", async () => {
    expect((await one("simplfy(x+x)")).message).toContain("¿Quisiste decir simplify?");
    expect((await one("eigenvalue(matrix([1,0],[0,2]))")).message).toContain("¿Quisiste decir eigenvalues?");
  });
  it("keeps implicit multiplication with variable-like names", async () => {
    expect((await one("a(b+c)")).text).toBe("a*(b+c)");
    expect((await one("x(x+1)")).text).toBe("x*(1+x)");
    expect((await one("R1(2)")).text).toBe("2*R1");
    expect((await one("alpha(x+1)")).text).toBe("alpha*(1+x)");
    expect((await one("pi(2)")).text).toBe("2*pi");
  });
  it("assigned variables may multiply a parenthesis", async () => {
    const items = await run("base = 3\nbase(2)");
    expect(items[1].text).toBe("6");
  });
  it("user functions are known and their bodies are checked when used", async () => {
    const items = await run("area(r) = pi*r^2\narea(2)\ng(x) = foo(x)\ng(1)");
    expect(items[1].text).toBe("4*pi");
    expect(items[2].kind).toBe("assign");
    expect(items[3].kind).toBe("error");
    expect(items[3].message).toContain("'foo'");
  });
  it("checks assignments and plots too", async () => {
    expect((await one("v = blah(3)")).kind).toBe("error");
  });
});

describe("aliases", () => {
  it("re, im, ln, conj, log2, sen, deg2rad, rad2deg", async () => {
    expect((await one("re(3+4*i)")).text).toBe("3");
    expect((await one("im(3+4*i)")).text).toBe("4");
    expect((await one("ln(e^2)")).text).toBe("2");
    expect((await one("conj(1+i)")).text).toBe("1-i");
    expect((await one("log2(8)")).text).toBe("3");
    expect((await one("sen(pi/2)")).text).toBe("1");
    expect((await one("deg2rad(180)")).text).toBe("pi");
    expect((await one("rad2deg(pi)")).text).toBe("180");
  });
  it("a user definition with the same name wins", async () => {
    const items = await run("re(z) = z + 1\nre(2)\nln = 5\nln(2)");
    expect(items[1].text).toBe("3");
    expect(items[3].text).toBe("10");
  });
  it("rewriteAliases handles nesting and leaves other calls alone", () => {
    expect(rewriteAliases("re(im(z)) + sin(ln(x))")).toBe("realpart(imagpart(z)) + sin(log(x))");
    expect(rewriteAliases("log2(x)")).toBe("log(x, 2)");
    expect(rewriteAliases("are(x)")).toBe("are(x)");
    expect(rewriteAliases("re(x)", (n) => n === "re")).toBe("re(x)");
  });
});

describe("calls.ts helpers", () => {
  const ctx: CallContext = {
    isBuiltin: (n) => ["sin", "cos", "simplify"].includes(n),
    isVariable: (n) => n === "k2x",
    userFunction: (n) => (n === "f" ? { params: ["t"], rhs: "t*bad(t)" } : undefined),
    knownNames: () => ["sin", "cos", "simplify"],
  };
  it("findUnknownCall", () => {
    expect(findUnknownCall("sin(x) + a(b)", ctx)).toBeNull();
    expect(findUnknownCall("k2x(3)", ctx)).toBeNull();
    expect(findUnknownCall("2*sinn(x)", ctx)).toBe("sinn");
    expect(findUnknownCall("f(2)", ctx)).toBe("bad");
  });
  it("looksLikeVariable", () => {
    for (const n of ["a", "x1", "x_0", "theta", "Omega2"]) expect(looksLikeVariable(n), n).toBe(true);
    for (const n of ["re", "foo", "ab"]) expect(looksLikeVariable(n), n).toBe(false);
  });
  it("suggestName", () => {
    expect(suggestName("simplfy", ["simplify", "expand"])).toBe("simplify");
    expect(suggestName("zzzz", ["simplify"])).toBeNull();
  });
});

describe("inequalities", () => {
  const cases: [string, string][] = [
    ["solve(x^2-4>0, x)", "x < -2 ∨ x > 2"],
    ["solve(2*x+1<5, x)", "x < 2"],
    ["solve(abs(x)<3, x)", "-3 < x < 3"],
    ["solve((x-1)/(x+2)>=0, x)", "x < -2 ∨ x ≥ 1"],
    ["solve(x^2-3*x+2<=0, x)", "1 ≤ x ≤ 2"],
    ["x^2 - 4 > 0", "x < -2 ∨ x > 2"],
    ["(x-2)^2 > 0", "x ≠ 2"],
    ["(x-2)^2 >= 0", "x ∈ ℝ"],
    ["(x-2)^2 <= 0", "x = 2"],
    ["x^2 + 1 < 0", "∅"],
    ["(x^2-1)/(x-1) > 0", "-1 < x < 1 ∨ x > 1"],
    ["1/x < 1", "x < 0 ∨ x > 1"],
    ["abs(x-1) >= 2", "x ≤ -1 ∨ x ≥ 3"],
    ["-1 < 2*t+1 <= 5", "-1 < t ≤ 2"],
    ["x^2 > 2", "x < -2^(1/2) ∨ x > 2^(1/2)"],
  ];
  for (const [src, want] of cases) {
    it(src, async () => {
      const r = await one(src);
      expect(r.kind).toBe("result");
      expect(r.text).toBe(want);
      expect(r.note).toBeUndefined();
      expect(r.inputLatex).toBe("");
      expect(r.latex).toContain("\\iff");
    });
  }
  it("numeric endpoints are flagged as approximate", async () => {
    const r = await one("x^5 - x - 1 > 0");
    expect(r.text).toMatch(/^x > 1\.167/);
    expect(r.note).toMatch(/aproximados/);
  });
  it("clear errors outside the supported class", async () => {
    expect((await one("sin(x) > 0")).message).toMatch(/polinomios/);
    expect((await one("x + y > 0")).message).toMatch(/varias variables/);
    expect((await one("solve(a*x > 1, x)")).message).toMatch(/otros símbolos/);
  });
  it("compares numbers", async () => {
    expect((await one("3 > 2")).text).toBe("verdadero");
    expect((await one("pi <= 3")).text).toBe("falso");
  });
  it("uses the sheet's variables", async () => {
    const items = await run("c = 4\nx^2 < c");
    expect(items[1].text).toBe("-2 < x < 2");
  });
  it("matchInequality does not take equations or assignments", () => {
    expect(matchInequality("solve(x^2=4, x)")).toBeNull();
    expect(matchInequality("a = 3")).toBeNull();
    expect(matchInequality("x >= 1")).toMatchObject({ sides: ["x", "1"], ops: [">="] });
  });
});

describe("definite integrals", () => {
  it("exact value replaces Nerdamer's decimal when it matches", async () => {
    const r = await one("defint(sin(x)^2, x, 0, 2*pi)");
    expect(r.text).toBe("pi");
    expect(r.note).toBeUndefined();
  });
  it("improper integrals: exact via the antiderivative, checked against Rust", async () => {
    rust.mockImplementation(async () => ({ value: 1, errorEstimate: 1e-12 }));
    expect((await one("defint(e^(-x), x, 0, Infinity)")).text).toBe("1");
    rust.mockImplementation(async () => ({ value: Math.PI, errorEstimate: 1e-12 }));
    expect((await one("defint(1/(1+x^2), x, -inf, inf)")).text).toBe("pi");
  });
  it("falls back to Rust's numeric value, marked as approximate", async () => {
    rust.mockImplementation(async () => ({ value: 0.8413447460685429, errorEstimate: 1e-11 }));
    const r = await one("defint(e^(-x^2/2)/sqrt(2*pi), x, -Infinity, 1)");
    expect(r.latex).toContain("\\approx 0.8413447461");
    expect(r.note).toMatch(/^Valor aproximado/);
    expect(rust).toHaveBeenCalledWith(expect.objectContaining({ a: "-inf", b: 1 }));
  });
  it("an interior pole is a divergence error, not Nerdamer's 0", async () => {
    rust.mockImplementation(async ({ a, b }) => {
      if (a === -1 && b === 1) throw new Error("La función no está definida o no es finita en x = 0");
      throw new Error("La integral no converge (error estimado 1e3 tras 2000 subdivisiones)");
    });
    const r = await one("defint(1/x, x, -1, 1)");
    expect(r.kind).toBe("error");
    expect(r.message).toMatch(/no converge.*x = 0.*Nerdamer da 0/);
  });
  it("a removable singularity is split and integrated", async () => {
    rust.mockImplementation(async ({ a, b }) => {
      if (a === -1 && b === 1) throw new Error("La función no está definida o no es finita en x = 0");
      return { value: 0.946083070367183, errorEstimate: 1e-13 };
    });
    const r = await one("defint(sin(x)/x, x, -1, 1)");
    expect(r.text).toBe("2*Si(1)");
  });
  it("a divergent improper integral with a known antiderivative", async () => {
    rust.mockImplementation(async () => {
      throw new Error("La integral no converge (resultado no finito)");
    });
    expect((await one("defint(1/x, x, 1, Infinity)")).message).toMatch(/diverge/);
  });
  it("nintegrate accepts fractions as bounds", async () => {
    rust.mockImplementation(async () => ({ value: 0.125, errorEstimate: 0 }));
    const r = await one("nintegrate(x, x, 0, 1/2)");
    expect(r.kind).toBe("numeric");
    expect(rust).toHaveBeenCalledWith(expect.objectContaining({ a: 0, b: 0.5 }));
  });
  it("symbolic bounds are left to Nerdamer", async () => {
    const r = await one("defint(x, x, 0, a)");
    expect(rust).not.toHaveBeenCalled();
    expect(r.kind).toBe("result");
  });
});

describe("limits", () => {
  it("replaces a result contradicted by the numeric check", async () => {
    const r = await one("limit(x - log(cosh(x)), x, Infinity)");
    expect(r.text).toBe("0.6931471806");
    expect(r.note).toMatch(/Nerdamer da ∞/);
  });
  it("estimates unevaluated limits", async () => {
    const r = await one("limit(sqrt(x^2+x)-x, x, Infinity)");
    expect(Number(r.text)).toBeCloseTo(0.5, 6);
    expect(r.note).toMatch(/^Valor aproximado/);
    expect(Number((await one("limit(cos(x)^(1/x^2), x, 0)")).text)).toBeCloseTo(Math.exp(-0.5), 5);
  });
  it("leaves correct results alone", async () => {
    for (const [src, want] of [
      ["limit(sin(x)/x, x, 0)", "1"],
      ["limit((sin(x)-x)/x^5, x, 0)", "-Inf"],
      ["limit(e^x/x^2, x, Infinity)", "Inf"],
      ["limit((1+1/x)^x, x, Infinity)", "e"],
    ]) {
      const r = await one(src);
      expect(r.text, src).toBe(want);
      expect(r.note, src).toBeUndefined();
    }
  });
  it("different one-sided limits", async () => {
    const r = await one("limit(abs(x)/x, x, 0)");
    expect(r.text).toBe("no existe");
    expect(r.note).toMatch(/izquierda -1.*derecha 1/);
  });
  it("with parameters, a contradicted result becomes an error", async () => {
    const r = await one("limit((1+x/n)^n, n, Infinity)");
    expect(r.kind).toBe("error");
    expect(r.message).toMatch(/no concuerda/);
  });
});

describe("infinite sums", () => {
  it("estimates a convergent series", async () => {
    const r = await one("sum(1/k^2, k, 1, Infinity)");
    expect(Number(r.text)).toBeCloseTo(Math.PI ** 2 / 6, 8);
    expect(r.note).toMatch(/^Valor aproximado/);
  });
  it("leaves a divergent one unevaluated", async () => {
    const r = await one("sum(1/k, k, 1, Infinity)");
    expect(r.text).toMatch(/^sum\(/);
  });
});

describe("numeric.ts", () => {
  it("realPolyRoots", () => {
    expect(realPolyRoots([-4, 0, 1])).toEqual([-2, 2]);
    expect(realPolyRoots([1, 0, 1])).toEqual([]);
    const r = realPolyRoots([-1, -1, 0, 0, 0, 1]);
    expect(r).toHaveLength(1);
    expect(r[0]).toBeCloseTo(1.1673039782614187, 12);
    expect(realPolyRoots([0, 0, -1, 1])).toEqual([0, 1]);
  });
  it("estimateLimit", () => {
    expect(estimateLimit((x) => Math.sin(x) / x, pointsToward(0, 1))).toMatchObject({ kind: "finite", value: 1 });
    expect(estimateLimit((x) => 1 / x, pointsToward(0, -1))).toMatchObject({ kind: "inf", sign: -1 });
    // Rounding makes sin(h) - h exactly 0 for tiny h: not a limit of 0.
    const t = estimateLimit((x) => (Math.sin(x) - x) / x ** 5, pointsToward(0, 1));
    expect(t).toMatchObject({ kind: "inf", sign: -1 });
    expect(estimateLimit((x) => Math.sin(x), pointsToInfinity(1)).kind).toBe("unclear");
  });
  it("estimateSeries", () => {
    expect(estimateSeries((k) => (-1) ** k / (2 * k + 1), 0)!.value).toBeCloseTo(Math.PI / 4, 10);
    expect(estimateSeries((k) => 1 / k, 1)).toBeNull();
    expect(estimateSeries(() => 1, 0)).toBeNull();
  });
});
