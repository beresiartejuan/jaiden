import { describe, expect, it } from "vitest";
import type { CellOutput, PlotSpec } from "../types";
import {
  cloneSpec,
  decoratePlotOutput,
  defaultSpec,
  describeSpec,
  evalConst,
  hasErrors,
  PARAM_DEFAULTS,
  describeParams,
  paramConfig,
  paramValues,
  parsePlotCommand,
  rangeParams,
  roundToStep,
  rowsForEngineError,
  runParams,
  stepDecimals,
  substituteParams,
  substituteSpec,
  withParam,
  sameSpec,
  specFromJson,
  specToCommand,
  specToJson,
  validateSpec,
  yRangeValues,
} from "./plotSpec";

const D = { plotXMin: -10, plotXMax: 10 };

const spec2 = (exprs: string[], x: Partial<PlotSpec["x"]> = {}): PlotSpec => ({
  mode: "2d",
  functions: exprs.map((expr) => ({ expr })),
  x: { var: "x", ...x },
  y: { var: "y" },
});

describe("evalConst", () => {
  it("evaluates numbers and constant expressions", () => {
    expect(evalConst("3")).toBe(3);
    expect(evalConst("-2.5e1")).toBe(-25);
    expect(evalConst(".5")).toBe(0.5);
    expect(evalConst("-2*pi")).toBeCloseTo(-2 * Math.PI);
    expect(evalConst("pi/2")).toBeCloseTo(Math.PI / 2);
    expect(evalConst("e^2")).toBeCloseTo(Math.E ** 2);
    expect(evalConst("-2^2")).toBe(-4);
    expect(evalConst("2^3^2")).toBe(512);
    expect(evalConst("sqrt(2)*(1+1)")).toBeCloseTo(2 * Math.SQRT2);
  });

  it("reports names it does not know as symbolic, and syntax errors as null", () => {
    expect(evalConst("a")).toBe("symbolic");
    expect(evalConst("2*L + 1")).toBe("symbolic");
    expect(evalConst("g(2)")).toBe("symbolic");
    expect(evalConst("")).toBeNull();
    expect(evalConst("1+")).toBeNull();
    expect(evalConst("(1")).toBeNull();
    expect(evalConst("1 2")).toBeNull();
    expect(evalConst("abc$")).toBeNull();
  });
});

describe("specToCommand", () => {
  it("uses the short form without bounds", () => {
    expect(specToCommand(spec2(["sin(x)"]), D)).toBe("plot(sin(x), x)");
    expect(specToCommand(spec2(["sin(t)", "cos(t)"], { var: "t" }), D)).toBe("plot(sin(t), cos(t), t)");
  });

  it("writes the bounds as typed and fills a missing one with the sheet default", () => {
    expect(specToCommand(spec2(["f(x)"], { min: "-2*pi", max: "2*pi" }), D)).toBe("plot(f(x), x, -2*pi, 2*pi)");
    expect(specToCommand(spec2(["f(x)"], { min: "0" }), D)).toBe("plot(f(x), x, 0, 10)");
    expect(specToCommand(spec2(["f(x)"], { max: "3" }), { plotXMin: -1, plotXMax: 1 })).toBe("plot(f(x), x, -1, 3)");
  });

  it("wraps bare-name bounds so plot() cannot take them for the variable", () => {
    expect(specToCommand(spec2(["x^2"], { min: "0", max: "L" }), D)).toBe("plot(x^2, x, 0, (L))");
    expect(specToCommand(spec2(["x^2"], { min: "-pi", max: "pi" }), D)).toBe("plot(x^2, x, -pi, pi)");
  });

  it("keeps commas inside parentheses and skips empty rows", () => {
    expect(specToCommand(spec2(["max(x, 2)", "", "  ", "min(x, -1)"]), D)).toBe("plot(max(x, 2), min(x, -1), x)");
    expect(specToCommand(spec2(["", " "]), D)).toBe("");
  });

  it("builds plot3d in short and full form", () => {
    const s: PlotSpec = { mode: "3d", functions: [{ expr: "x*y" }], x: { var: "x" }, y: { var: "y" } };
    expect(specToCommand(s, D)).toBe("plot3d(x*y, x, y)");
    s.y.max = "3";
    expect(specToCommand(s, D)).toBe("plot3d(x*y, x, -10, 10, y, -10, 3)");
  });
});

describe("parsePlotCommand", () => {
  it("reads every form of plot", () => {
    expect(parsePlotCommand("plot(sin(x))")).toEqual(spec2(["sin(x)"]));
    expect(parsePlotCommand("plot(sin(t), t)")).toEqual(spec2(["sin(t)"], { var: "t" }));
    expect(parsePlotCommand("plot(f(x), diff(f(x), x), x, -3, 3)")).toEqual(spec2(["f(x)", "diff(f(x), x)"], { min: "-3", max: "3" }));
    expect(parsePlotCommand("plot(max(x, 2), x, -2*pi, 2*pi)")).toEqual(spec2(["max(x, 2)"], { min: "-2*pi", max: "2*pi" }));
    expect(parsePlotCommand("plot(x^2, x, -pi, pi)")).toEqual(spec2(["x^2"], { min: "-pi", max: "pi" }));
  });

  it("ignores comments and blank lines but needs exactly one command", () => {
    expect(parsePlotCommand("# gráfico\n\nplot(x^2, x)\n")).toEqual(spec2(["x^2"]));
    expect(parsePlotCommand("f(x) = x\nplot(f(x), x)")).toBeNull();
    expect(parsePlotCommand("")).toBeNull();
    expect(parsePlotCommand("x^2")).toBeNull();
    expect(parsePlotCommand("plot(x^2, x) + 1")).toBeNull();
    expect(parsePlotCommand("plotx(x)")).toBeNull();
    expect(parsePlotCommand("plot()")).toBeNull();
    expect(parsePlotCommand("plot(, x)")).toBeNull();
  });

  it("refuses commands whose meaning depends on the sheet", () => {
    // L may be the upper bound (if it has a value) or the variable.
    expect(parsePlotCommand("plot(x^2, x, 0, L)")).toBeNull();
    expect(parsePlotCommand("plot3d(x*y, x, a, 1, y, 0, 1)")).toBeNull();
  });

  it("unwraps the parentheses specToCommand puts around bare-name bounds", () => {
    expect(parsePlotCommand("plot(x^2, x, 0, (L))")).toEqual(spec2(["x^2"], { min: "0", max: "L" }));
    expect(parsePlotCommand("plot(x^2, x, 0, 2*L)")).toEqual(spec2(["x^2"], { min: "0", max: "2*L" }));
  });

  it("treats bounds that use the variable as more functions, like plot() does", () => {
    expect(parsePlotCommand("plot(x, x, 0, 2*x)")).toEqual(spec2(["x", "x", "0", "2*x"]));
  });

  it("reads plot3d", () => {
    expect(parsePlotCommand("plot3d(sin(sqrt(x^2+y^2)), x, -6, 6, y, -6, 6)")).toEqual({
      mode: "3d",
      functions: [{ expr: "sin(sqrt(x^2+y^2))" }],
      x: { var: "x", min: "-6", max: "6" },
      y: { var: "y", min: "-6", max: "6" },
    });
    expect(parsePlotCommand("plot3d(u*v, u^2, u, v)")).toEqual({
      mode: "3d",
      functions: [{ expr: "u*v" }, { expr: "u^2" }],
      x: { var: "u" },
      y: { var: "v" },
    });
    expect(parsePlotCommand("plot3d(x*y)")).toBeNull();
    expect(parsePlotCommand("plot3d(x*y, x, x)")).toBeNull();
  });

  it("round-trips with specToCommand", () => {
    for (const cmd of [
      "plot(sin(x), x)",
      "plot(f(x), diff(f(x), x), x, -3, 3)",
      "plot(max(x, 2), x, -2*pi, 2*pi)",
      "plot(x^2, x, 0, (L))",
      "plot3d(x*y, x, y)",
      "plot3d(sin(x)*cos(y), x, -pi, pi, y, 0, 2*pi)",
    ]) {
      expect(specToCommand(parsePlotCommand(cmd)!, D), cmd).toBe(cmd);
    }
  });
});

describe("JSON", () => {
  it("writes only non-default fields, numbers as numbers and expressions as text", () => {
    expect(specToJson(spec2(["sin(x)"]))).toEqual({ mode: "2d", functions: [{ expr: "sin(x)" }] });
    const s = spec2(["sin(t)"], { var: "t", min: "-2*pi", max: "10" });
    s.functions[0].color = "#ff0000";
    s.functions[0].label = "seno";
    s.yRange = { min: "-1.5", max: "pi" };
    const json = specToJson(s);
    expect(json).toEqual({
      mode: "2d",
      functions: [{ expr: "sin(t)", color: "#ff0000", label: "seno" }],
      x: { var: "t", min: "-2*pi", max: 10 },
      yRange: { min: -1.5, max: "pi" },
    });
    expect(Object.keys(json)).toEqual(["mode", "functions", "x", "yRange"]);
    expect(Object.keys((json.functions as object[])[0])).toEqual(["expr", "color", "label"]);
  });

  it("keeps texts that would not read back the same as numbers", () => {
    expect(specToJson(spec2(["x"], { min: "1.0", max: "1e3" })).x).toEqual({ min: "1.0", max: "1e3" });
  });

  it("writes y only in 3D and yRange only in 2D", () => {
    const s: PlotSpec = { mode: "3d", functions: [{ expr: "x*y" }], x: { var: "x" }, y: { var: "v", max: "2" }, yRange: { min: "0", max: "1" } };
    expect(specToJson(s)).toEqual({ mode: "3d", functions: [{ expr: "x*y" }], y: { var: "v", max: 2 } });
    expect(specToJson({ ...s, mode: "2d" })).toEqual({ mode: "2d", functions: [{ expr: "x*y" }], yRange: { min: 0, max: 1 } });
  });

  it("round-trips", () => {
    const s = spec2(["a", "max(x, 2)"], { min: "-2*pi", max: "3" });
    s.functions[1].color = "#00aaff";
    s.yRange = { min: "-1", max: "1" };
    expect(specFromJson(JSON.parse(JSON.stringify(specToJson(s))))).toEqual(s);
  });

  it("rejects unusable objects and drops invalid optional fields", () => {
    expect(specFromJson(null)).toBeNull();
    expect(specFromJson({ mode: "4d", functions: [{ expr: "x" }] })).toBeNull();
    expect(specFromJson({ mode: "2d", functions: [] })).toBeNull();
    expect(specFromJson({ mode: "2d", functions: [{ expr: 3 }] })).toBeNull();
    expect(specFromJson({ mode: "2d", functions: "x" })).toBeNull();
    expect(
      specFromJson({
        mode: "2d",
        functions: [{ expr: "x", color: "red", label: 4 }],
        x: { var: "1x", min: true, max: Infinity },
        yRange: { min: 0 },
      }),
    ).toEqual(spec2(["x"]));
  });
});

describe("validateSpec", () => {
  const ok = (s: PlotSpec) => expect(hasErrors(validateSpec(s, D)), JSON.stringify(validateSpec(s, D))).toBe(false);

  it("accepts valid specs, symbolic bounds included", () => {
    ok(spec2(["sin(x)"]));
    ok(spec2(["max(x, 2)", ""], { min: "-2*pi", max: "2*pi" }));
    ok(spec2(["x^2"], { min: "0", max: "L" }));
  });

  it("asks for a function", () => {
    expect(validateSpec(spec2([""]), D).functions[0]).toBe("Escribe una función para graficar.");
    expect(validateSpec(spec2(["", "  "]), D).functions[0]).toBe("Escribe una función para graficar.");
  });

  it("flags malformed functions", () => {
    expect(validateSpec(spec2(["sin(x"]), D).functions[0]).toMatch(/paréntesis/);
    expect(validateSpec(spec2(["x", "1, 2"]), D).functions[1]).toMatch(/comas/);
  });

  it("checks variables", () => {
    expect(validateSpec(spec2(["x"], { var: "" }), D).xVar).toMatch(/Escribe/);
    expect(validateSpec(spec2(["x"], { var: "2x" }), D).xVar).toMatch(/no válido/);
    expect(validateSpec(spec2(["x"], { var: "pi" }), D).xVar).toMatch(/constante/);
    expect(validateSpec(spec2(["x"], { var: "j" }), D, "j").xVar).toMatch(/constante/);
    const s: PlotSpec = { mode: "3d", functions: [{ expr: "x" }], x: { var: "x" }, y: { var: "x" } };
    expect(validateSpec(s, D).yVar).toMatch(/distintas/);
  });

  it("checks bounds", () => {
    expect(validateSpec(spec2(["x"], { min: "abc+" }), D).xMin).toMatch(/no es un número/);
    expect(validateSpec(spec2(["x"], { min: "3", max: "1" }), D).xMax).toBe("«Hasta» debe ser mayor que «desde».");
    expect(validateSpec(spec2(["x"], { min: "pi", max: "pi" }), D).xMax).toMatch(/mayor/);
    // An empty bound takes the sheet default: 20 > 10.
    expect(validateSpec(spec2(["x"], { min: "20" }), D).xMax).toMatch(/mayor/);
    expect(validateSpec(spec2(["x"], { min: "x" }), D).xMin).toMatch(/variable x/);
    expect(validateSpec(spec2(["x"], { min: "1/0" }), D).xMin).toMatch(/finito/);
    expect(validateSpec(spec2(["x"], { min: "1, 2" }), D).xMin).toMatch(/comas/);
  });

  it("checks the manual y range (constants only)", () => {
    const s = spec2(["x"]);
    s.yRange = { min: "", max: "a" };
    const e = validateSpec(s, D);
    expect(e.yRangeMin).toMatch(/Escribe/);
    expect(e.yRangeMax).toMatch(/constantes/);
    expect(yRangeValues({ min: "-pi", max: "pi" }).range![1]).toBeCloseTo(Math.PI);
    expect(yRangeValues({ min: "2", max: "1" }).maxError).toMatch(/mayor/);
  });
});

describe("output", () => {
  const out: CellOutput = {
    durationMs: 1,
    items: [
      {
        kind: "plot",
        line: 1,
        variable: "x",
        xMin: -1,
        xMax: 1,
        vars: {},
        series: [
          { label: "sin(x)", latex: "", expr: "sin(x)", xs: [], ys: [] },
          { label: "cos(x)", latex: "", expr: "cos(x)", xs: [], ys: [] },
        ],
      },
    ],
  };

  it("applies colours and labels by plotted function (empty rows skipped) and the y range", () => {
    const s = spec2(["sin(x)", "", "cos(x)"]);
    s.functions[2].color = "#123456";
    s.functions[0].label = " seno ";
    s.yRange = { min: "-2", max: "2" };
    const item = decoratePlotOutput(out, s).items[0];
    if (item.kind !== "plot") throw new Error();
    expect(item.series.map((x) => [x.color, x.name])).toEqual([
      [undefined, "seno"],
      ["#123456", undefined],
    ]);
    expect(item.yView).toEqual([-2, 2]);
    // The engine output is not modified.
    expect(out.items[0]).not.toHaveProperty("yView");
  });

  it("points engine errors about unknown variables at the functions using them", () => {
    const s = spec2(["a*x", "x^2", "sin(a)"]);
    expect(rowsForEngineError("La variable 'a' no tiene valor numérico", s)).toEqual([0, 2]);
    expect(rowsForEngineError("Otro error", s)).toEqual([]);
  });

  it("describes the spec", () => {
    expect(describeSpec(spec2(["sin(x)", "cos(x)"], { max: "pi" }), D)).toBe("sin(x), cos(x) · x de -10 a pi");
    expect(describeSpec(spec2([""]), D)).toBe("Sin funciones");
  });
});

describe("helpers", () => {
  it("clones with a stable key order and compares", () => {
    const a = defaultSpec("3d");
    const b = cloneSpec(a);
    expect(b).toEqual(a);
    expect(b).not.toBe(a);
    expect(sameSpec(a, b)).toBe(true);
    b.functions[0].color = "#000000";
    expect(sameSpec(a, b)).toBe(false);
  });
});

describe("adjustable constants", () => {
  const base = spec2(["a*sin(b*x)"], { min: "-(L)", max: "2*L" });

  it("fills unset fields with the defaults and widens the range to show the value", () => {
    expect(paramConfig(base, "a")).toEqual({ name: "a", ...PARAM_DEFAULTS });
    const s = { ...base, params: [{ name: "a", value: 8 }, { name: "b", min: 3, max: 1, value: -7, step: -1 }] };
    expect(paramConfig(s, "a")).toEqual({ name: "a", value: 8, min: -5, max: 8, step: 0.1 });
    // A broken range or step falls back to the defaults (then widened to the value).
    expect(paramConfig(s, "b")).toEqual({ name: "b", value: -7, min: -7, max: 5, step: 0.1 });
  });

  it("withParam stores only non-default fields and keeps value and range consistent", () => {
    let s = withParam(base, "a", { value: 2 });
    expect(s.params).toEqual([{ name: "a", value: 2 }]);
    expect(base.params).toBeUndefined(); // not mutated
    s = withParam(s, "a", { value: 12 });
    expect(s.params).toEqual([{ name: "a", value: 12, max: 12 }]);
    s = withParam(s, "a", { max: 4 }); // a bound past the value moves the value inside
    expect(paramConfig(s, "a")).toMatchObject({ value: 4, max: 4 });
    expect(withParam(s, "a", { min: 9 })).toEqual(s); // min ≥ max is not stored
    s = withParam(s, "b", { step: 0.5 });
    expect(s.params!.map((p) => p.name)).toEqual(["a", "b"]);
    expect(withParam(s, "b", { step: 0.1 }).params![1]).toEqual({ name: "b" });
  });

  it("run options, values, range constants and captions", () => {
    const s = withParam(withParam(base, "a", { value: 2 }), "zz", { value: 7 });
    expect(runParams(s)).toEqual({ values: { a: 2, zz: 7 }, fallback: 1 });
    expect(paramValues(s, ["a", "b"])).toEqual({ a: 2, b: 1 });
    expect([...rangeParams(s, ["a", "b", "L"])]).toEqual(["L"]);
    expect(describeParams(withParam(s, "b", { value: 0.30000000000000004 }), ["a", "b"])).toBe("a = 2, b = 0.3");
  });

  it("rounds slider values to the step", () => {
    expect(stepDecimals(0.1)).toBe(1);
    expect(stepDecimals(0.25)).toBe(2);
    expect(stepDecimals(5)).toBe(0);
    expect(roundToStep(0.1 + 0.2, 0.1)).toBe(0.3);
    expect(roundToStep(2.345, 1)).toBe(2);
  });

  it("substitutes values as whole tokens", () => {
    const v = { a: 2, b: -0.5, L: 3 };
    expect(substituteParams("a*sin(b*x) + ab + a(x) + 2a + 1e5 + L^2", v)).toBe("2*sin((-0.5)*x) + ab + a(x) + 2*2 + 1e5 + 3^2");
    expect(substituteParams("sin(x)", v)).toBe("sin(x)");
    const s = substituteSpec(withParam(base, "a", { value: 2 }), { a: 2, b: 1, L: 3 });
    expect(s.functions[0].expr).toBe("2*sin(1*x)");
    expect(s.x).toEqual({ var: "x", min: "-(3)", max: "2*3" });
    expect(s.params).toBeUndefined();
    expect(specToCommand(s, D)).toBe("plot(2*sin(1*x), x, -(3), 2*3)");
  });

  it("JSON: canonical, non-default fields only, names still written somewhere", () => {
    let s = withParam(base, "b", { step: 0.5, value: 2 });
    s = withParam(s, "a", { value: 1 }); // all defaults: not written
    s = withParam(s, "gone", { value: 3 }); // not in any function or range: dropped
    s = withParam(s, "L", { min: 0, max: 10, value: 4 });
    const json = specToJson(s);
    expect(json.params).toEqual([{ name: "b", value: 2, step: 0.5 }, { name: "L", value: 4, min: 0, max: 10 }]);
    expect(Object.keys((json.params as object[])[1])).toEqual(["name", "value", "min", "max"]);
    const back = specFromJson(JSON.parse(JSON.stringify(json)))!;
    expect(back.params).toEqual([{ name: "b", value: 2, step: 0.5 }, { name: "L", value: 4, min: 0, max: 10 }]);
    expect(specToJson(back)).toEqual(json);
    expect(specToJson(base)).not.toHaveProperty("params");
  });

  it("JSON: bad entries are ignored", () => {
    const s = specFromJson({
      mode: "2d",
      functions: [{ expr: "a*x" }],
      params: [{ name: "a", value: "2", min: 0 }, { name: "1x" }, "b", { name: "a", value: 5 }, { value: 3 }],
    })!;
    expect(s.params).toEqual([{ name: "a", min: 0 }]);
    expect(specFromJson({ mode: "2d", functions: [{ expr: "x" }], params: {} })!.params).toBeUndefined();
  });
});
