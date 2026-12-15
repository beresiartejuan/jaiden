// Plot cells in the open sheet: running with the context of the cells above, form edits and undo,
// conversions, the file format and Markdown.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({
  sampleFunction: vi.fn(async (a: { xMin: number; xMax: number }) => ({ xs: [a.xMin, a.xMax], ys: [0, 1] })),
  sampleSurface: vi.fn(async (a: { nx: number; ny: number }) => ({
    xs: Array.from({ length: a.nx }, (_, i) => i),
    ys: Array.from({ length: a.ny }, (_, i) => i),
    zs: new Array(a.nx * a.ny).fill(0),
  })),
  integrateNumeric: vi.fn(async () => ({ value: 1, errorEstimate: 0 })),
}));

import { createLocalEngine } from "../engine/local";
import { DEFAULT_SETTINGS, type Cell, type PlotSpec } from "../types";
import { toasts } from "../ui/state.svelte";
import { exportMarkdown, importMarkdown } from "./markdown";
import { makeSheet, newCell, newPlotCell, parseSheet, serializeSheet } from "./model";
import { parsePlotCommand, withParam } from "./plotSpec";
import { SheetSession } from "./session.svelte";

const spec = (cmd: string): PlotSpec => parsePlotCommand(cmd)!;
const plotCell = (cmd: string): Cell => newPlotCell(spec(cmd), DEFAULT_SETTINGS);

function setup(cells: Cell[]) {
  const s = new SheetSession(createLocalEngine());
  s.load(makeSheet("Hoja", cells), null, false);
  return s;
}
const settle = async (s: SheetSession) => {
  await vi.waitFor(() => expect(s.runs.anyRunning).toBe(false));
};

beforeEach(() => toasts.splice(0));

describe("running", () => {
  it("uses the functions and variables of the cells above, in sheet order", async () => {
    const s = setup([newCell("math", "f(x) = a*x^2\na = 2"), plotCell("plot(f(x), x, 0, (L))"), newCell("math", "L = 3")]);
    await settle(s);
    // L is defined below the plot cell: not visible yet when "Ejecutar todo" reaches it, so it is
    // an adjustable constant (default value 1).
    const p = s.sheet.cells[1];
    expect(s.runs.outputs[p.id].items[0]).toMatchObject({ kind: "plot", xMax: 1, params: ["L"] });
    s.moveCell(2, -1);
    s.moveCell(1, -1);
    await s.runs.runAll();
    const item = s.runs.outputs[p.id].items[0];
    expect(item).toMatchObject({ kind: "plot", xMin: 0, xMax: 3 });
    expect(item).not.toHaveProperty("params");
    if (item.kind === "plot") expect(item.series[0].expr).toMatch(/2\*x\^2/);
  });

  it("does not see what an isolated cell defines, and defines nothing itself", async () => {
    const iso = newCell("math", "g(x) = x + 1");
    iso.isolated = true;
    const s = setup([iso, plotCell("plot(g(x), x)"), newCell("math", "x")]);
    await settle(s);
    expect(s.runs.outputs[s.sheet.cells[1].id].items[0].kind).toBe("error");
    expect(s.runs.outputs[s.sheet.cells[2].id].items[0]).toMatchObject({ kind: "result", text: "x" });
  });

  it("runs plot3d", async () => {
    const s = setup([plotCell("plot3d(x*y, x, -1, 1, y, 0, 2)")]);
    await settle(s);
    expect(s.runs.outputs[s.sheet.cells[0].id].items[0]).toMatchObject({ kind: "plot3d", yMin: 0, yMax: 2 });
  });

  it("goes stale when the form changes the command, not when only a colour changes", async () => {
    const s = setup([plotCell("plot(sin(x), x)")]);
    await settle(s);
    const c = s.sheet.cells[0];
    const next = structuredClone(spec("plot(sin(x), x)"));
    next.functions[0].color = "#112233";
    s.editPlot(c, next, { text: "color0" });
    expect(s.runs.isStale(c)).toBe(false);
    next.functions[0].expr = "cos(x)";
    s.editPlot(c, next, { text: "f0" });
    expect(c.source).toBe("plot(cos(x), x)");
    expect(s.runs.isStale(c)).toBe(true);
  });
});

describe("editing and undo", () => {
  it("typing in one field is one step; structural changes are their own steps", () => {
    vi.useFakeTimers();
    try {
      const s = setup([plotCell("plot(x, x)")]);
      const c = s.sheet.cells[0];
      const edit = (mut: (p: PlotSpec) => void, how: { text: string } | { step: string }) => {
        const next = structuredClone($state.snapshot(c.plot!)) as PlotSpec;
        mut(next);
        s.editPlot(c, next, how);
      };
      edit((p) => (p.functions[0].expr = "x^"), { text: "f0" });
      edit((p) => (p.functions[0].expr = "x^2"), { text: "f0" });
      edit((p) => p.functions.push({ expr: "" }), { step: "añadir función" });
      edit((p) => (p.functions[1].expr = "3"), { text: "f1" });
      edit((p) => (p.mode = "3d"), { step: "cambiar a gráfico 3D" });
      expect(c.source).toBe("plot3d(x^2, 3, x, y)");

      expect(s.undo()).toBe(true); // 2D again
      expect(s.sheet.cells[0].plot!.mode).toBe("2d");
      expect(s.undo()).toBe(true); // "3" typed in the second row
      expect(s.sheet.cells[0].plot!.functions.map((f) => f.expr)).toEqual(["x^2", ""]);
      expect(s.undo()).toBe(true); // the row added
      expect(s.sheet.cells[0].plot!.functions.map((f) => f.expr)).toEqual(["x^2"]);
      expect(s.undo()).toBe(true); // all the typing in the first row
      expect(s.sheet.cells[0].source).toBe("plot(x, x)");
      expect(s.redo()).toBe(true);
      expect(s.sheet.cells[0].source).toBe("plot(x^2, x)");
    } finally {
      vi.useRealTimers();
    }
  });

  it("a colour change alone is an undo step", () => {
    const s = setup([plotCell("plot(x, x)")]);
    const c = s.sheet.cells[0];
    const next = structuredClone($state.snapshot(c.plot!)) as PlotSpec;
    next.functions[0].color = "#abcdef";
    s.editPlot(c, next, { step: "color" });
    s.history.flush();
    expect(s.history.canUndo).toBe(true);
    s.undo();
    expect(s.sheet.cells[0].plot!.functions[0].color).toBeUndefined();
  });

  it("inserts an empty plot cell and duplicates a plot cell with its own spec", () => {
    const s = setup([newCell("math", "1")]);
    s.insertCell(1, "plot");
    const p = s.sheet.cells[1];
    expect(p.type).toBe("plot");
    expect(p.source).toBe("");
    expect(p.plot).toEqual({ mode: "2d", functions: [{ expr: "" }], x: { var: "x" }, y: { var: "y" } });
    s.duplicateCell(1);
    const d = s.sheet.cells[2];
    expect(d.plot).toEqual(p.plot);
    d.plot!.functions[0].expr = "x";
    expect(p.plot!.functions[0].expr).toBe("");
  });
});

describe("conversion", () => {
  it("plot cell → math cell gives the equivalent command", () => {
    const s = setup([plotCell("plot(sin(x), x, -2*pi, 2*pi)")]);
    const c = s.sheet.cells[0];
    expect(s.canConvert(c, "math")).toBe(true);
    expect(s.canConvert(c, "markdown")).toBe(false);
    s.convertCell(c, "math");
    expect(c).toMatchObject({ type: "math", source: "plot(sin(x), x, -2*pi, 2*pi)" });
    expect(c.plot).toBeUndefined();
    s.undo();
    expect(s.sheet.cells[0].type).toBe("plot");
  });

  it("math cell with one plot command → plot cell, only when it can be read", () => {
    const s = setup([newCell("math", "plot(f(x), g(x), x, -3, 3)"), newCell("math", "f(x) = x\nplot(f(x), x)"), newCell("markdown", "plot(x)")]);
    const [a, b, c] = s.sheet.cells;
    expect(s.canConvert(a, "plot")).toBe(true);
    expect(s.canConvert(b, "plot")).toBe(false);
    expect(s.canConvert(c, "plot")).toBe(false);
    expect(s.canConvert(c, "math")).toBe(true);
    s.convertCell(a, "plot");
    expect(a.type).toBe("plot");
    expect(a.plot!.functions.map((f) => f.expr)).toEqual(["f(x)", "g(x)"]);
    expect(a.source).toBe("plot(f(x), g(x), x, -3, 3)");
  });

  it("does nothing with an isolated cell's flag or unknown types", () => {
    const s = setup([{ ...newCell("math", "plot(x, x)"), isolated: true }, { ...newCell("math", "x"), type: "future" }]);
    const [a, b] = s.sheet.cells;
    s.convertCell(a, "plot");
    expect(a.isolated).toBeUndefined();
    expect(s.canConvert(b, "math")).toBe(false);
  });
});

describe("file format", () => {
  it("writes source + plot in canonical order and reads it back", () => {
    const c = plotCell("plot(sin(t), t, -2*pi, 10)");
    c.plot!.functions[0].color = "#ff0000";
    c.plot!.yRange = { min: "-1", max: "1" };
    const text = serializeSheet(makeSheet("G", [c]), false, "Jaiden 0.8.0");
    const cell = JSON.parse(text).cells[0];
    expect(Object.keys(cell)).toEqual(["type", "source", "plot"]);
    expect(cell).toEqual({
      type: "plot",
      source: "plot(sin(t), t, -2*pi, 10)",
      plot: { mode: "2d", functions: [{ expr: "sin(t)", color: "#ff0000" }], x: { var: "t", min: "-2*pi", max: 10 }, yRange: { min: -1, max: 1 } },
    });
    const back = parseSheet(text);
    expect(back.cells[0].plot).toEqual(c.plot);
    expect(serializeSheet(back, false, "Jaiden 0.8.0")).toBe(text);
    expect(serializeSheet(back, true, "Jaiden 0.8.0")).toBe(JSON.stringify(JSON.parse(text)));
  });

  it("the structured part wins; source is rewritten from it", () => {
    const sheet = parseSheet(
      JSON.stringify({ format: "jaiden", version: 2, cells: [{ type: "plot", source: "plot(viejo, x)", plot: { mode: "2d", functions: [{ expr: "x^3" }] } }] }),
    );
    expect(sheet.cells[0].source).toBe("plot(x^3, x)");
  });

  it("falls back to source when plot is missing or invalid", () => {
    for (const plot of [undefined, { mode: "2d" }, "x"]) {
      const sheet = parseSheet(JSON.stringify({ format: "jaiden", version: 2, cells: [{ type: "plot", source: "plot(x^2, x, 0, 1)", plot }] }));
      expect(sheet.cells[0].plot, JSON.stringify(plot)).toEqual(spec("plot(x^2, x, 0, 1)"));
      expect(sheet.cells[0].extra).toBeUndefined();
    }
  });

  it("keeps an unreadable plot cell untouched (read-only)", () => {
    const raw = { type: "plot", source: "nada", plot: { mode: "5d" }, isolated: true, futuro: 1 };
    const text = JSON.stringify({ format: "jaiden", version: 2, meta: { generator: "x" }, cells: [raw] });
    const sheet = parseSheet(text);
    expect(sheet.cells[0].plot).toBeUndefined();
    expect(JSON.parse(serializeSheet(sheet, true, "x")).cells[0]).toEqual(raw);
  });

  it("uses the sheet's default range for a missing bound", () => {
    const sheet = parseSheet(
      JSON.stringify({ format: "jaiden", version: 2, settings: { plotXMin: -1 }, cells: [{ type: "plot", source: "", plot: { mode: "2d", functions: [{ expr: "x" }], x: { max: 4 } } }] }),
    );
    expect(sheet.cells[0].source).toBe("plot(x, x, -1, 4)");
  });
});

describe("Markdown", () => {
  it("exports a jaiden-plot block with the JSON and imports it back", () => {
    const c = plotCell("plot3d(x*y, x, -1, 1, y, 0, 2)");
    c.plot!.functions[0].label = "silla";
    const md = exportMarkdown(makeSheet("G", [newCell("math", "a = 1"), c]));
    expect(md).toContain("```jaiden-plot\n{\n  \"mode\": \"3d\",");
    const back = importMarkdown(md);
    expect(back.cells.map((x) => x.type)).toEqual(["math", "plot"]);
    expect(back.cells[1].plot).toEqual(c.plot);
    expect(back.cells[1].source).toBe("plot3d(x*y, x, -1, 1, y, 0, 2)");
  });

  it("imports a hand-written command and keeps unreadable blocks as math", () => {
    const back = importMarkdown("```jaiden-plot\nplot(sin(x), x)\n```\n\n```jaiden-plot\n{roto\n```\n");
    expect(back.cells.map((x) => [x.type, x.source])).toEqual([
      ["plot", "plot(sin(x), x)"],
      ["math", "{roto"],
    ]);
  });

  it("exports the plot with the form's labels as image alt text", async () => {
    const c = plotCell("plot(sin(x), x)");
    c.plot!.functions[0].label = "seno";
    const s = setup([c]);
    await settle(s);
    const md = exportMarkdown(s.snapshot(), $state.snapshot(s.runs.outputs) as never, { plotImage: () => "img.png" });
    expect(md).toContain("![Gráfico de sin(x)](img.png)");
  });
});

describe("adjustable constants", () => {
  it("runs with the form's values, keeps the sheet's definitions and lists the constants", async () => {
    const c = plotCell("plot(a*sin(b*x), x)");
    c.plot = withParam(c.plot!, "a", { value: 2 });
    const s = setup([newCell("math", "b = 3"), c]);
    await settle(s);
    const item = s.runs.outputs[c.id].items[0];
    expect(item).toMatchObject({ kind: "plot", params: ["a"], vars: { a: 2 } });
    if (item.kind === "plot") expect(item.series[0].expr).toBe("a*sin(3*x)");
    // The definition goes away: b becomes a constant too (default value).
    s.editSource(s.sheet.cells[0], "c = 1");
    await s.runs.runAll();
    expect(s.runs.outputs[c.id].items[0]).toMatchObject({ params: ["a", "b"], vars: { a: 2, b: 1 } });
  });

  it("a slider change is one undo step and does not change the command", () => {
    vi.useFakeTimers();
    try {
      const s = setup([plotCell("plot(a*x, x)")]);
      const c = s.sheet.cells[0];
      // What PlotCell does when a slider is released (and again for a keyboard nudge right after).
      s.editPlot(c, withParam($state.snapshot(c.plot!) as PlotSpec, "a", { value: 2.5 }), { text: "param:a" });
      s.editPlot(c, withParam($state.snapshot(c.plot!) as PlotSpec, "a", { value: 2.6 }), { text: "param:a" });
      expect(c.source).toBe("plot(a*x, x)");
      expect(s.runs.isStale(c)).toBe(false);
      expect(s.sheet.cells[0].plot!.params).toEqual([{ name: "a", value: 2.6 }]);
      expect(s.undo()).toBe(true);
      expect(s.sheet.cells[0].plot!.params).toBeUndefined();
      expect(s.undo()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Convertir en cálculo replaces the constants by their values; back to a plot they are constants again", async () => {
    const c = plotCell("plot(a*sin(x), x, 0, (L))");
    c.plot = withParam(withParam(c.plot!, "a", { value: -2 }), "L", { value: 4, max: 10 });
    const s = setup([newCell("math", "k = 1"), c]);
    await settle(s);
    s.convertCell(c, "math");
    expect(c.type).toBe("math");
    expect(c.source).toBe("plot((-2)*sin(x), x, 0, 4)");
    expect(c.plot).toBeUndefined();
    await settle(s);
    expect(s.runs.outputs[c.id].items[0]).toMatchObject({ kind: "plot", xMax: 4, vars: {} });
    expect(s.runs.outputs[c.id].items[0]).not.toHaveProperty("params");
    expect(s.runs.isStale(c)).toBe(false);
    // Nothing was defined for the cells below.
    expect((await s.engine.runCell("a", DEFAULT_SETTINGS)).items[0]).toMatchObject({ text: "a" });
    // A math cell with free symbols becomes a plot cell whose symbols are constants.
    s.editSource(c, "plot(m*x + q, x)");
    s.convertCell(c, "plot");
    await s.runs.runCell(c.id);
    expect(s.runs.outputs[c.id].items[0]).toMatchObject({ kind: "plot", params: ["m", "q"] });
  });

  it("saves the settings in the file and in Markdown, and reads them back", () => {
    const c = plotCell("plot(a*x, x)");
    c.plot = withParam(c.plot!, "a", { value: 2, step: 0.5 });
    const text = serializeSheet(makeSheet("G", [c]), false, "Jaiden 0.8.0");
    expect(JSON.parse(text).cells[0].plot.params).toEqual([{ name: "a", value: 2, step: 0.5 }]);
    const back = parseSheet(text);
    expect(back.cells[0].plot!.params).toEqual([{ name: "a", value: 2, step: 0.5 }]);
    expect(serializeSheet(back, false, "Jaiden 0.8.0")).toBe(text);
    const md = exportMarkdown(makeSheet("G", [c]));
    expect(md).toContain('"params": [');
    expect(importMarkdown(md).cells[0].plot!.params).toEqual([{ name: "a", value: 2, step: 0.5 }]);
  });
});
