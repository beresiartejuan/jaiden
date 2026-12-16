import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({
  sampleFunction: vi.fn(async (a: { samples: number }) => ({
    xs: [0, 1],
    ys: [0, 1].slice(0, Math.min(2, a.samples)),
  })),
  sampleSurface: vi.fn(async (a: { nx: number; ny: number }) => ({
    xs: Array.from({ length: a.nx }, (_, i) => i),
    ys: Array.from({ length: a.ny }, (_, i) => i),
    zs: new Array(a.nx * a.ny).fill(0),
  })),
  integrateNumeric: vi.fn(async () => ({ value: 1.5, errorEstimate: 1e-9 })),
}));

import { integrateNumeric, sampleFunction, sampleSurface } from "../api";
import { DEFAULT_SETTINGS, type OutputItem, type Settings } from "../types";
import { createLocalEngine as createEngine } from "./local";
import { formatDecimal, splitTopLevel } from "./parse";

const engine = createEngine();
const S: Settings = { ...DEFAULT_SETTINGS };
const run = async (src: string, s: Settings = S) => (await engine.runCell(src, s)).items;
const one = async (src: string, s: Settings = S) => (await run(src, s))[0] as any;

beforeEach(() => {
  engine.reset();
  vi.clearAllMocks();
});

describe("assignments", () => {
  it("defines variables and uses them", async () => {
    const [a, r] = (await run("a = 3\na^2 + 1")) as any[];
    expect(a).toMatchObject({ kind: "assign", line: 1 });
    expect(a.latex).toBe("a = 3");
    expect(r.kind).toBe("result");
    expect(r.text).toBe("10");
  });

  it("defines functions and uses them", async () => {
    const [d, r] = (await run("f(x) = x^2 + 1\nf(3)")) as any[];
    expect(d.kind).toBe("assign");
    expect(d.latex).toMatch(/^f\\left\(x\\right\) = /);
    expect(r.text).toBe("10");
  });

  it("functions combine with free symbols", async () => {
    const items = await run("g(x) = x^2\ng(y)+1");
    expect((items[1] as any).text).toBe("1+y^2");
  });
});

describe("symbolic results", () => {
  it("diff", async () => {
    expect((await one("diff(x^3, x)")).text).toBe("3*x^2");
  });
  it("integrate", async () => {
    const r = await one("integrate(x*sin(x), x)");
    expect(r.text).toBe("sin(x)-x*cos(x)");
    expect(r.latex).toContain("\\sin");
    expect(r.inputLatex).toContain("\\int");
  });
  it("solve, factor, limit, sum, matrices", async () => {
    expect((await one("solve(x^2-4, x)")).text).toBe("{2, -2}");
    expect((await one("factor(x^2-1)")).text).toBe("(1+x)*(-1+x)");
    expect((await one("limit(sin(x)/x, x, 0)")).text).toBe("1");
    expect((await one("sum(k, k, 1, 10)")).text).toBe("55");
    const m = await one("invert(matrix([1,2],[3,4]))");
    expect(m.text).toBe("matrix([-2, 1], [3/2, -1/2])");
    expect(m.latex.length).toBeGreaterThan(0);
    // Nerdamer integrates defint numerically (0.3333…); Jaiden recovers the exact value.
    expect((await one("defint(x^2, x, 0, 1)")).text).toBe("1/3");
  });
  it("unsolvable integral is a result with a nintegrate note", async () => {
    const items = await run("integrate(tan(x^3), x)");
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe("result");
    expect((items[0] as any).note).toContain("nintegrate");
  });
});

describe("plot", () => {
  it("explicit variable and range", async () => {
    const p = await one("plot(sin(x), cos(x), x, -pi, 5)");
    expect(p).toMatchObject({ kind: "plot", variable: "x", xMin: -Math.PI, xMax: 5 });
    expect(p.series.map((s: any) => s.label)).toEqual(["sin(x)", "cos(x)"]);
    expect(sampleFunction).toHaveBeenCalledTimes(2);
    expect(sampleFunction).toHaveBeenCalledWith(
      expect.objectContaining({ expr: "sin(x)", var: "x", xMin: -Math.PI, xMax: 5, samples: S.plotSamples }),
    );
  });
  it("variable only: default range", async () => {
    const p = await one("plot(t^2, t)");
    expect(p).toMatchObject({ variable: "t", xMin: S.plotXMin, xMax: S.plotXMax });
    expect(sampleFunction).toHaveBeenCalledWith(expect.objectContaining({ expr: "t^2", var: "t" }));
  });
  it("no variable: x and default range, custom settings", async () => {
    const p = await one("plot(x^2)", { ...S, plotXMin: -1, plotXMax: 2, plotSamples: 50 });
    expect(p).toMatchObject({ variable: "x", xMin: -1, xMax: 2 });
    expect(sampleFunction).toHaveBeenCalledWith(expect.objectContaining({ samples: 50 }));
  });
  it("expands user functions and variables", async () => {
    await run("a = 2\nf(x) = a*x^2 + 1");
    const p = await one("\n\nplot(f(x), x, 0, 1)".trim());
    expect(p.kind).toBe("plot");
    expect(p.series[0].label).toBe("f(x)");
    expect(p.series[0].expr).toBe("1+2*x^2");
    expect(p.series[0].latex).toContain("x^{2}");
    expect(p.vars).toEqual({});
  });
  it("a user-assigned plot variable is not substituted", async () => {
    await run("x = 5");
    const p = await one("plot(x^2, x, 0, 1)");
    expect(p.series[0].expr).toBe("x^2");
  });
  it("errors on symbols without numeric value", async () => {
    const items = await run("plot(k*x, x, 0, 1)");
    expect(items).toEqual([{ kind: "error", line: 1, message: "La variable 'k' no tiene valor numérico" }]);
    expect(sampleFunction).not.toHaveBeenCalled();
  });
  it("rust syntax tweaks", async () => {
    await run("plot(x^-2 + x!, x, 1, 2)");
    const expr = (sampleFunction as any).mock.calls[0][0].expr as string;
    expect(expr).not.toMatch(/\^-/);
    expect(expr).not.toMatch(/\bfact\(/);
  });
});

describe("plot3d", () => {
  it("full form with ranges and several surfaces", async () => {
    const p = await one("plot3d(x^2 + y^2, sin(x)*y, x, -2, 2, y, 0, pi)");
    expect(p).toMatchObject({ kind: "plot3d", xVar: "x", yVar: "y", xMin: -2, xMax: 2, yMin: 0, yMax: Math.PI });
    expect(p.series.map((s: any) => s.label)).toEqual(["x^2 + y^2", "sin(x)*y"]);
    expect(p.series[0]).toMatchObject({ nx: 80, ny: 80 });
    expect(p.series[0].zs).toHaveLength(6400);
    expect(sampleSurface).toHaveBeenCalledTimes(2);
    expect(sampleSurface).toHaveBeenCalledWith(
      expect.objectContaining({ expr: "x^2+y^2", xVar: "x", yVar: "y", xMin: -2, xMax: 2, yMin: 0, nx: 80, ny: 80 }),
    );
  });
  it("short form uses the default range on both axes", async () => {
    const p = await one("plot3d(u*v, u, v)", { ...S, plotXMin: -3, plotXMax: 4 });
    expect(p).toMatchObject({ xVar: "u", yVar: "v", xMin: -3, xMax: 4, yMin: -3, yMax: 4 });
  });
  it("expands user functions and variables", async () => {
    await run("a = 2\nf(x, y) = a*x*y + 1");
    const p = await one("plot3d(f(x, y), x, y)");
    expect(p.kind).toBe("plot3d");
    expect(p.series[0].expr).toBe("1+2*x*y");
    expect(p.vars).toEqual({});
  });
  it("errors", async () => {
    expect(((await run("plot3d(x, x, 0, 1)"))[0] as any).message).toContain("Uso: plot3d");
    expect(((await run("plot3d(x, x, 1, 0, y, 0, 1)"))[0] as any).message).toContain("rango");
    expect(((await run("plot3d(x, x, x)"))[0] as any).message).toContain("distintas");
    expect(((await run("plot3d(k*x, x, y)"))[0] as any).message).toContain("'k'");
    expect(sampleSurface).not.toHaveBeenCalled();
  });
});

describe("plot cells: adjustable constants", () => {
  const P = (values: Record<string, number> = {}) => ({ params: { values, fallback: 1 } });
  const runP = async (src: string, values: Record<string, number> = {}) =>
    (await engine.runCell(src, S, P(values))).items[0] as any;

  it("binds free symbols to the slider values (default for the rest) and lists them in order", async () => {
    const p = await runP("plot(a*sin(b*x + c), x, -1, 1)", { a: 2, c: -0.5 });
    expect(p.kind).toBe("plot");
    expect(p.params).toEqual(["a", "b", "c"]);
    expect(p.vars).toEqual({ a: 2, b: 1, c: -0.5 });
    // The constants stay symbolic in the expression: only Rust's `vars` give them a value.
    expect(p.series[0].expr).toMatch(/\ba\b/);
    expect(sampleFunction).toHaveBeenCalledWith(expect.objectContaining({ vars: { a: 2, b: 1, c: -0.5 } }));
  });

  it("names defined by the sheet are not constants (and keep the sheet's value)", async () => {
    await run("a = 3");
    const p = await runP("plot(a*sin(b*x), x)", { a: 9 });
    expect(p.params).toEqual(["b"]);
    expect(p.series[0].expr).toBe("3*sin(b*x)");
    expect(p.vars).toEqual({ b: 1 });
  });

  it("constants inside sheet functions stay symbolic through the expansion", async () => {
    await run("f(x) = k*x^2 + m");
    const p = await runP("plot(f(x), x, 0, 1)", { k: 2.5 });
    expect(p.params).toEqual(["k", "m"]);
    expect(p.series[0].expr).toMatch(/\bk\b/);
    expect(p.series[0].expr).toMatch(/\bm\b/);
    expect(p.vars).toEqual({ k: 2.5, m: 1 });
  });

  it("an undefined function call is not a constant", async () => {
    const items = (await engine.runCell("plot(g(x), x)", S, P())).items;
    expect(items[0]).toMatchObject({ kind: "error", message: "La variable 'g' no tiene valor numérico" });
  });

  it("range bounds written as expressions bind constants; bare names stay the short form", async () => {
    const p = await runP("plot(sin(x), x, 0, (L))", { L: 4 });
    expect(p).toMatchObject({ xMin: 0, xMax: 4, params: ["L"] });
    const q = await runP("plot(sin(w*x), x, -(L), 2*L)", { L: 2 });
    expect(q).toMatchObject({ xMin: -2, xMax: 4, params: ["w", "L"] });
    // plot(a, b, x, y): functions a, b, x of the variable y (bare names are never bounds here).
    const r = await runP("plot(a, b, x, y)");
    expect(r).toMatchObject({ kind: "plot", variable: "y", xMin: S.plotXMin, xMax: S.plotXMax });
    expect(r.params).toEqual(["a", "b", "x"]);
  });

  it("3D surfaces bind constants too", async () => {
    const p = await runP("plot3d(a*x*y, x, -1, 1, y, 0, (h))", { a: -2, h: 3 });
    expect(p).toMatchObject({ kind: "plot3d", yMax: 3, params: ["a", "h"] });
    expect(sampleSurface).toHaveBeenCalledWith(expect.objectContaining({ vars: { a: -2 } }));
  });

  it("without the option (math cells) free symbols are still errors and nothing is listed", async () => {
    expect((await one("plot(k*x, x)")).message).toContain("'k'");
    const p = await one("plot(sin(x), x)");
    expect(p).not.toHaveProperty("params");
  });
});

describe("nintegrate", () => {
  it("numeric bounds", async () => {
    const r = await one("nintegrate(sin(x), x, 0, pi/2)");
    expect(r.kind).toBe("numeric");
    expect(r.value).toBe(1.5);
    expect(r.errorEstimate).toBe(1e-9);
    expect(r.latex).toContain("\\int_{0}^{");
    expect(r.latex).toContain("\\approx");
    expect(integrateNumeric).toHaveBeenCalledWith({ expr: "sin(x)", var: "x", a: 0, b: Math.PI / 2, vars: {} });
  });
  it("infinite bounds", async () => {
    await run("nintegrate(exp(-x^2), x, -inf, Infinity)");
    expect(integrateNumeric).toHaveBeenCalledWith(expect.objectContaining({ a: "-inf", b: "inf" }));
    await run("nintegrate(exp(-x), x, 0, infinity)");
    expect(integrateNumeric).toHaveBeenLastCalledWith(expect.objectContaining({ a: 0, b: "inf" }));
  });
  it("unbound symbol errors", async () => {
    const r = await one("nintegrate(k*x, x, 0, 1)");
    expect(r.message).toBe("La variable 'k' no tiene valor numérico");
  });
});

describe("line handling", () => {
  it("errors do not stop later lines and keep source line numbers", async () => {
    const items = await run("# comment\n\n1 +\n2 + 2\nsqrt(2");
    expect(items.map((i: OutputItem) => [i.kind, i.line])).toEqual([
      ["error", 3],
      ["result", 4],
      ["error", 5],
    ]);
    expect((items[0] as any).message).toMatch(/operando/);
    expect((items[1] as any).text).toBe("4");
  });
  it("comments and blank lines yield nothing", async () => {
    expect(await run("# hi\n   \n")).toEqual([]);
  });
  it("reports duration", async () => {
    const out = await engine.runCell("1+1", S);
    expect(out.durationMs).toBeGreaterThanOrEqual(0);
  });
});

describe("reset and completions", () => {
  it("reset clears vars and functions", async () => {
    await run("a = 3\nf(x) = x + a");
    expect(engine.completions().map((c) => c.label)).toEqual(expect.arrayContaining(["a", "f"]));
    engine.reset();
    expect((await one("a")).text).toBe("a");
    const items = await run("f(2)");
    expect((items[0] as any).text).not.toBe("5");
    expect(engine.completions().map((c) => c.label)).not.toContain("f");
  });
  it("completions include shortcuts and constants", () => {
    const labels = engine.completions().map((c) => c.label);
    expect(labels).toEqual(expect.arrayContaining(["plot", "nintegrate", "pi", "e", "diff", "integrate"]));
  });
});

describe("decimals", () => {
  it("shown when enabled and differs from exact", async () => {
    const r = await one("sqrt(2)", { ...S, showDecimal: true, precision: 5 });
    expect(r.decimal).toBe("1.4142");
    expect((await one("1/3", { ...S, precision: 10 })).decimal).toBe("0.3333333333");
  });
  it("hidden when disabled", async () => {
    expect((await one("sqrt(2)", { ...S, showDecimal: false })).decimal).toBeUndefined();
  });
  it("absent for integers and symbolic results", async () => {
    expect((await one("2+3")).decimal).toBeUndefined();
    expect((await one("x+sqrt(2)")).decimal).toBeUndefined();
  });
});

describe("parse helpers", () => {
  it("splitTopLevel", () => {
    expect(splitTopLevel("f(a,b), [1,2], x")).toEqual(["f(a,b)", "[1,2]", "x"]);
  });
  it("formatDecimal", () => {
    expect(formatDecimal("1.4142135623730950488", 5)).toBe("1.4142");
    expect(formatDecimal("0.5000000000000000", 10)).toBe("0.5");
    expect(formatDecimal("1.4142135623730950488", 18)).toBe("1.41421356237309504");
  });
});

describe("imaginary unit", () => {
  const J: Settings = { ...DEFAULT_SETTINGS, imaginaryUnit: "j" };
  afterEach(() => {
    engine.reset(); // restores unit "i"
  });

  it("defaults to i", async () => {
    expect((await one("sqrt(-4)")).text).toBe("2*i");
    expect((await one("i^2")).text).toBe("-1");
  });

  it("switches to j and back", async () => {
    expect((await one("sqrt(-4)", J)).text).toBe("2*j");
    expect((await one("sqrt(-4)", J)).latex).toBe("2 \\cdot j");
    expect((await one("j^2", J)).text).toBe("-1");
    const items = (await run("i = 3\ni + 1", J)) as any[];
    expect(items[0].kind).toBe("assign");
    expect(items[1].text).toBe("4");
    // 'i' was a user variable under j; it is dropped (with a notice) when i becomes the unit again.
    const back = (await run("sqrt(-4)")) as any[];
    expect(back[0]).toMatchObject({ kind: "error", line: 0 });
    expect(back[1].text).toBe("2*i");
  });

  it("solves with the current unit", async () => {
    expect((await one("solve(y^2+1,y)", J)).text).toMatch(/j/);
  });

  it("rejects invalid or reserved units and keeps the previous one", async () => {
    for (const bad of ["1x", "", "a b", "sin", "pi", "e", "plot"]) {
      const items = await run("sqrt(-4)", { ...DEFAULT_SETTINGS, imaginaryUnit: bad });
      expect(items[0]).toMatchObject({ kind: "error", line: 0 });
      expect((items[0] as any).message).toContain(`La unidad imaginaria '${bad}' no es válida`);
      expect((items[1] as any).text).toBe("2*i");
    }
  });

  it("drops a user variable that clashes with the new unit", async () => {
    await run("j = 5");
    const items = (await run("j", J)) as any[];
    expect(items[0]).toMatchObject({ kind: "error", line: 0 });
    expect(items[1].text).toBe("j");
    expect(engine.completions().filter((c) => c.label === "j" && c.type === "variable")).toHaveLength(0);
  });

  it("refuses to assign the current unit", async () => {
    expect((await one("j = 2", J)).message).toMatch(/reservada/);
    expect((await one("i = 2")).message).toMatch(/reservada/);
  });

  it("plot and nintegrate reject complex expressions", async () => {
    const p = await one("plot(x + j, x)", J);
    expect(p).toMatchObject({ kind: "error" });
    expect(p.message).toMatch(/complejos \(contiene j\).*graficar/);
    const n = await one("nintegrate(sqrt(-4)*x, x, 1, 2)", { ...DEFAULT_SETTINGS });
    expect(n.message).toMatch(/complejos \(contiene i\).*integrar numéricamente/);
    expect(sampleFunction).not.toHaveBeenCalled();
    expect(integrateNumeric).not.toHaveBeenCalled();
  });

  it("does not mistake sin(x) for the unit i", async () => {
    expect((await one("plot(sin(x), x)")).kind).toBe("plot");
    expect((await one("nintegrate(sin(x), x, 0, 1)")).kind).toBe("numeric");
  });

  it("formats complex decimals with both units", async () => {
    expect((await one("sqrt(-2)")).decimal).toBe("1.414213562*i");
    expect((await one("(1+2*j)/(3-j)", J)).decimal).toBe("0.1+0.7*j");
    expect((await one("-j", J)).decimal).toBeUndefined();
  });

  it("completions include the current unit", async () => {
    const find = () => engine.completions().filter((c) => c.detail === "Unidad imaginaria");
    expect(find().map((c) => c.label)).toEqual(["i"]);
    await run("1", J);
    expect(find().map((c) => c.label)).toEqual(["j"]);
  });
});

describe("unevaluated results get a note", () => {
  const cases: [string, RegExp][] = [
    ["defint(e^(-x^2), x, -inf, inf)", /^Valor aproximado \(integración numérica/],
    ["limit(1/x, x, 0)", /límite no existe: los límites laterales son distintos/],
    ["limit(sin(1/x), x, 0)", /límite de forma exacta/],
    ["sum(1/k^2, k, 1, inf)", /suma de forma exacta/],
    ["integrate(e^(x^2), x)", /integral de forma simbólica.*nintegrate/],
    ["product(1/k, k, 1, inf)", /producto de forma exacta/],
    ["solve(x = x + 1, x)", /no encontró soluciones/],
    ["solveEquations([x+y=1, x+y=2])", /sistema.*incompatibles/],
  ];
  for (const [src, re] of cases) {
    it(src, async () => {
      const r = await one(src);
      expect(r.kind).toBe("result");
      expect(r.note).toMatch(re);
      expect(r.decimal).toBeUndefined();
    });
  }
  it("computed results have no note", async () => {
    for (const src of ["limit(sin(x)/x, x, 0)", "integrate(x, x)", "sum(k, k, 1, 10)", "defint(x^2, x, 0, 1)", "solve(x^2-4, x)"]) {
      expect((await one(src)).note).toBeUndefined();
    }
  });
  it("plot refuses unevaluated expressions", async () => {
    const q = await one("plot(integrate(e^(x^2), x), x)");
    expect(q).toMatchObject({ kind: "error" });
    expect(q.message).toContain("nintegrate");
    expect(sampleFunction).not.toHaveBeenCalled();
  });
});

describe("protected names", () => {
  it("rejects nerdamer functions as variable or function names", async () => {
    expect((await one("sin = 3")).message).toBe("No puedes usar 'sin' como nombre: es una función de Nerdamer.");
    expect((await one("diff(x) = x")).message).toBe("No puedes usar 'diff' como nombre: es una función de Nerdamer.");
    for (const name of ["integrate", "solve", "sum", "matrix", "sqrt", "log", "defint", "limit"]) {
      expect((await one(`${name} = 1`)).message).toContain(`'${name}'`);
    }
  });
  it("rejects constants, the imaginary unit and Jaiden commands", async () => {
    expect((await one("e = 2")).message).toMatch(/'e'.*constante/);
    expect((await one("pi(x) = x")).message).toMatch(/'pi'.*constante/);
    expect((await one("i = 2")).message).toMatch(/unidad imaginaria/);
    expect((await one("plot = 1")).message).toMatch(/comando de Jaiden/);
    expect((await one("nintegrate(x) = x")).message).toMatch(/comando de Jaiden/);
    expect((await one("plot3d = 1")).message).toMatch(/comando de Jaiden/);
  });
  it("allows ordinary names, including single-letter C and S", async () => {
    for (const src of ["a = 1", "C = 2", "S = 3", "sine = 4", "f(x) = x"]) {
      expect((await one(src)).kind).toBe("assign");
    }
  });
  it("the protected unit follows the setting", async () => {
    const J: Settings = { ...DEFAULT_SETTINGS, imaginaryUnit: "j" };
    expect((await one("i = 2", J)).kind).toBe("assign");
    expect((await one("j = 2", J)).message).toMatch(/unidad imaginaria/);
    engine.reset();
  });
});

describe("protection settings", () => {
  const NO_BUILTINS: Settings = { ...DEFAULT_SETTINGS, protectBuiltins: false };
  const SHORT: Settings = { ...DEFAULT_SETTINGS, protectShortNames: true };
  const LIST: Settings = { ...DEFAULT_SETTINGS, protectedNames: ["g", "c"] };

  it("by default blocks builtins but allows C and S as variables", async () => {
    expect((await one("sin = 3")).kind).toBe("error");
    expect((await one("C = 2")).kind).toBe("assign");
    expect((await one("S = 3")).kind).toBe("assign");
    expect((await one("C(x) = x")).message).toBe("No puedes usar 'C' como nombre: es una función de Nerdamer.");
  });

  it("protectShortNames also blocks single-letter builtins as variables", async () => {
    expect((await one("C = 2", SHORT)).message).toBe("No puedes usar 'C' como nombre: es una función de Nerdamer.");
    expect((await one("S = 3", SHORT)).message).toMatch(/'S'.*función de Nerdamer/);
    expect((await one("m = 2", SHORT)).kind).toBe("assign");
    expect((await one("sin = 3", SHORT)).message).toMatch(/'sin'/);
  });

  it("protectBuiltins false allows builtin names, which then work as variables", async () => {
    expect((await one("sin = 3", NO_BUILTINS)).kind).toBe("assign");
    expect((await one("sin + 1", NO_BUILTINS)).text).toBe("4");
    expect((await one("sum = 2", NO_BUILTINS)).kind).toBe("assign");
  });

  it("protectShortNames is irrelevant when protectBuiltins is false", async () => {
    expect((await one("C = 2", { ...SHORT, protectBuiltins: false })).kind).toBe("assign");
  });

  it("constants, the unit and Jaiden commands stay protected without protectBuiltins", async () => {
    const off = { ...NO_BUILTINS, protectShortNames: true };
    expect((await one("e = 2", off)).message).toMatch(/'e'.*constante/);
    expect((await one("pi = 2", off)).message).toMatch(/'pi'.*constante/);
    expect((await one("i = 2", off)).message).toMatch(/unidad imaginaria/);
    expect((await one("plot = 1", off)).message).toMatch(/comando de Jaiden/);
    expect((await one("nintegrate = 1", off)).message).toMatch(/comando de Jaiden/);
    expect((await one("inf = 1", off)).message).toMatch(/comando de Jaiden/);
  });

  it("the user list blocks names as variables and as functions", async () => {
    expect((await one("g = 2", LIST)).message).toBe(
      "No puedes usar 'g' como nombre: está en tu lista de nombres protegidos (Ajustes → Nombres protegidos).",
    );
    expect((await one("g(x) = x^2", LIST)).message).toMatch(/'g'.*lista de nombres protegidos/);
    expect((await one("c = 2", LIST)).message).toMatch(/'c'.*lista/);
    expect((await one("h = 2", LIST)).kind).toBe("assign");
  });

  it("the user list also applies when protectBuiltins is false", async () => {
    expect((await one("g = 2", { ...NO_BUILTINS, protectedNames: ["g"] })).message).toMatch(/lista de nombres protegidos/);
    expect((await one("sin = 2", { ...NO_BUILTINS, protectedNames: ["sin"] })).message).toMatch(/lista de nombres protegidos/);
  });

  it("a name in the list is refused even if it was a user variable before", async () => {
    expect((await one("g = 2")).kind).toBe("assign");
    expect((await one("g = 3", LIST)).kind).toBe("error");
    expect(await one("g", LIST)).toMatchObject({ kind: "result", text: "2" });
  });

  it("the settings reach the runner through runCell for each assignment", async () => {
    const items = (await run("g = 1\nh = 2\nc = 3", LIST)) as any[];
    expect(items.map((i) => i.kind)).toEqual(["error", "assign", "error"]);
  });
});

describe("rust errors", () => {
  it("pass through untranslated", async () => {
    (integrateNumeric as any).mockRejectedValueOnce("La integral no converge");
    expect((await one("nintegrate(1/x, x, 0, 1)")).message).toBe("La integral no converge");
  });
});

describe("isolated cells", () => {
  const txt = async (src: string) => ((await run(src)) as any[])[0].text;
  const iso = async (src: string) => (await engine.runCell(src, S, { isolated: true })).items as any[];

  it("do not see variables from other cells and do not leak their own", async () => {
    await run("a = 1");
    expect((await iso("a"))[0].text).toBe("a");
    const items = await iso("a = 5\na*2");
    expect(items[1].text).toBe("10");
    expect(await txt("a")).toBe("1");
  });

  it("see their own lines even when the name exists elsewhere", async () => {
    await run("a = 1");
    expect((await iso("a = 2\na^2"))[1].text).toBe("4");
  });

  it("do not see outside functions nor leak inside ones", async () => {
    await run("f(x) = x + 1\nb = 7");
    const items = await iso("f(2)");
    expect(items[0].text).not.toBe("3");
    await iso("g(x) = x^2\ng(3)");
    expect(await txt("g(3)")).not.toBe("9");
    expect(await txt("f(2)")).toBe("3");
    expect(await txt("b")).toBe("7");
    const names = engine.completions().map((c) => c.label);
    expect(names).toContain("f");
    expect(names).not.toContain("g");
  });

  it("restore the context after an error", async () => {
    await run("a = 1\nh(x) = 2*x");
    const items = await iso("a = 9\nsolve(\nzz = 3");
    expect(items.some((i) => i.kind === "error")).toBe(true);
    expect(await txt("a")).toBe("1");
    expect(await txt("h(4)")).toBe("8");
    expect(await txt("zz")).toBe("zz");
  });

  it("restore the context when the run throws", async () => {
    await run("a = 1");
    const spy = vi.spyOn(performance, "now").mockImplementationOnce(() => 0).mockImplementationOnce(() => {
      throw new Error("boom");
    });
    await expect(iso("a = 5")).rejects.toThrow("boom");
    spy.mockRestore();
    expect(await txt("a")).toBe("1");
  });

  it("keep run-all ordering: cells after an isolated one are unaffected", async () => {
    engine.reset();
    const cells = [
      { src: "a = 1", isolated: false },
      { src: "a = 100\na + 1", isolated: true },
      { src: "a + 1", isolated: false },
    ];
    const out: any[][] = [];
    for (const c of cells) out.push((await engine.runCell(c.src, S, { isolated: c.isolated })).items as any[]);
    expect(out[1][1].text).toBe("101");
    expect(out[2][0].text).toBe("2");
  });

  it("still apply protected names", async () => {
    const items = await iso("sin = 3");
    expect(items[0].kind).toBe("error");
  });
});
