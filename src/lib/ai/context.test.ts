import { describe, expect, it } from "vitest";
import type { Cell, CellOutput, OutputItem } from "../types";
import { formatOutputItem, serializeSheet } from "./context";

const mk = (id: string, type: "math" | "markdown", source: string): Cell => ({ id, type, source });
const out = (...items: OutputItem[]): CellOutput => ({ items, durationMs: 1 });

describe("formatOutputItem", () => {
  it("result with decimal", () => {
    expect(formatOutputItem({ kind: "result", line: 1, inputLatex: "", latex: "\\frac{1}{3}", text: "1/3", decimal: "0.3333" })).toBe("1/3 (≈ 0.3333)");
  });
  it("result without decimal", () => {
    expect(formatOutputItem({ kind: "result", line: 1, inputLatex: "", latex: "2x", text: "2*x" })).toBe("2*x");
  });
  it("assign uses latex", () => {
    expect(formatOutputItem({ kind: "assign", line: 1, latex: "f(x)=x^{2}" })).toBe("f(x)=x^{2}");
  });
  it("numeric shows value ± error", () => {
    expect(formatOutputItem({ kind: "numeric", line: 1, latex: "", value: 1.7724538509055159, errorEstimate: 1e-9 })).toBe("1.77245385091 ± 1.0e-9");
  });
  it("error", () => {
    expect(formatOutputItem({ kind: "error", line: 3, message: "boom" })).toBe("Error línea 3: boom");
  });
  it("plot3d", () => {
    const s = { label: "x*y", latex: "", expr: "", nx: 2, ny: 1, xs: [0, 1], ys: [0], zs: [null, 4] as (number | null)[] };
    expect(
      formatOutputItem({ kind: "plot3d", line: 1, xVar: "x", yVar: "y", xMin: -1, xMax: 1, yMin: 0, yMax: 2, vars: {}, series: [s] }),
    ).toBe("Superficie 3D de x*y en x ∈ [-1, 1], y ∈ [0, 2], z entre 4 y 4");
    expect(
      formatOutputItem({ kind: "plot3d", line: 1, xVar: "x", yVar: "y", xMin: -1, xMax: 1, yMin: 0, yMax: 2, vars: {}, series: [{ ...s, zs: [null, null] }] }),
    ).toContain("sin valores finitos");
  });
  it("plot", () => {
    const s = { label: "f(x)", latex: "", expr: "", xs: [], ys: [] };
    expect(formatOutputItem({ kind: "plot", line: 1, variable: "x", xMin: -3, xMax: 3, vars: {}, series: [s, { ...s, label: "sin(x)" }] })).toBe(
      "Gráfico de f(x), sin(x) en [-3, 3]",
    );
  });
});

describe("serializeSheet", () => {
  const cells = [mk("a", "markdown", "# Hola"), mk("b", "math", "f(x) = x^2\ndiff(f(x), x)"), mk("c", "math", "1+1")];
  const outputs = {
    b: out({ kind: "assign", line: 1, latex: "f(x)=x^2" }, { kind: "result", line: 2, inputLatex: "", latex: "2x", text: "2*x" }),
  };

  it("numbers cells, tags types and marks the focused one", () => {
    const s = serializeSheet({ title: "Mi hoja", imaginaryUnit: "j", cells, outputs, focusedId: "b" });
    expect(s).toContain("Título de la hoja: Mi hoja");
    expect(s).toContain("Unidad imaginaria: j");
    expect(s).toContain("[1] (texto)\n# Hola");
    expect(s).toContain("[2] (cálculo) <- CELDA ENFOCADA\nf(x) = x^2");
    expect(s).toContain("  - 2*x");
    expect(s).toContain("[3] (cálculo)\n1+1\nResultados: (sin ejecutar)");
    expect(s).not.toContain("[1] (texto) <-");
  });

  it("keeps the focused cell and neighbours when over budget", () => {
    const big = Array.from({ length: 30 }, (_, i) => mk(`c${i}`, "math", `x${i} = ${"9".repeat(300)}`));
    const s = serializeSheet({ title: "T", imaginaryUnit: "i", cells: big, outputs: {}, focusedId: "c15", budget: 3000 });
    expect(s.length).toBeLessThanOrEqual(3000);
    expect(s).toContain("[16] (cálculo) <- CELDA ENFOCADA");
    expect(s).toContain("[15] (cálculo)");
    expect(s).toContain("[17] (cálculo)");
    expect(s).toMatch(/omitidas? por tamaño/);
    expect(s).not.toContain("[1] (cálculo)");
    // order is preserved
    expect(s.indexOf("[15] (cálculo)")).toBeLessThan(s.indexOf("[16] (cálculo)"));
  });

  it("truncates a focused cell that alone exceeds the budget", () => {
    const huge = [mk("a", "markdown", "z".repeat(5000)), mk("b", "math", "1")];
    const s = serializeSheet({ title: "T", imaginaryUnit: "i", cells: huge, outputs: {}, focusedId: "a", budget: 1000 });
    expect(s.length).toBeLessThanOrEqual(1000);
    expect(s).toContain("CELDA ENFOCADA");
    expect(s).toContain("recortado");
  });
});
