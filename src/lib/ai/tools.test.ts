import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({
  sampleFunction: vi.fn(async () => ({ xs: [0, 1], ys: [0, 1] })),
  sampleSurface: vi.fn(async () => ({ xs: [0], ys: [0], zs: [0] })),
  integrateNumeric: vi.fn(async () => ({ value: 1.5, errorEstimate: 1e-9 })),
}));

import { createScratchEvaluator } from "./evaluate";
import { createTestHost, type TestHost } from "./testHost";
import { availableTools, cellList, describeCall, executeTool, modeFor, toolSpecs, TOOL_NAMES } from "./tools";
import { DEFAULT_PERMISSIONS, type AiPermissions } from "./types";
import { createLocalEngine } from "../engine/local";
import { DEFAULT_SETTINGS } from "../types";

const perms = (p: Partial<AiPermissions>): AiPermissions => ({ ...DEFAULT_PERMISSIONS, ...p });

describe("permission gating", () => {
  it("defaults: reading, insert/modify/run ask, evaluate allow, internet blocked and not offered", () => {
    expect(modeFor("read_sheet", DEFAULT_PERMISSIONS)).toBe("allow");
    expect(modeFor("insert_cell", DEFAULT_PERMISSIONS)).toBe("ask");
    expect(modeFor("edit_cell", DEFAULT_PERMISSIONS)).toBe("ask");
    expect(modeFor("delete_cell", DEFAULT_PERMISSIONS)).toBe("ask");
    expect(modeFor("run_cells", DEFAULT_PERMISSIONS)).toBe("ask");
    expect(modeFor("evaluate", DEFAULT_PERMISSIONS)).toBe("allow");
    expect(modeFor("web_fetch", DEFAULT_PERMISSIONS)).toBe("block");
    const names = availableTools(DEFAULT_PERMISSIONS);
    expect(names).not.toContain("web_fetch");
    expect(names).toContain("insert_cell");
  });

  it("blocked tools are omitted from the specs sent to the model", () => {
    const names = availableTools(perms({ readSheet: false, modify: "block", run: "block", internet: "allow" }));
    expect(names).not.toContain("read_sheet");
    expect(names).not.toContain("read_cell");
    expect(names).not.toContain("edit_cell");
    expect(names).not.toContain("delete_cell");
    expect(names).not.toContain("run_cells");
    expect(names).toEqual(["insert_cell", "evaluate", "web_fetch"]);
    expect(toolSpecs(names).map((s) => s.name)).toEqual(names);
  });

  it("everything blocked leaves no tools", () => {
    const all = perms({ readSheet: false, insert: "block", modify: "block", run: "block", evaluate: "block", internet: "block" });
    expect(availableTools(all)).toEqual([]);
  });

  it("every tool has a JSON schema with Spanish description", () => {
    for (const n of TOOL_NAMES) {
      const [s] = toolSpecs([n]);
      expect(s.name).toBe(n);
      expect(s.description.length).toBeGreaterThan(20);
      expect((s.parameters as { type: string }).type).toBe("object");
    }
  });
});

describe("tool execution against the local engine", () => {
  let host: TestHost;
  beforeEach(() => {
    host = createTestHost([
      ["markdown", "# Título"],
      ["math", "a = 3\nb = a^2"],
      ["math", "diff(x^3, x)"],
    ]);
  });

  it("read_sheet and read_cell use 1-based numbers", async () => {
    const r = await executeTool("read_sheet", {}, host);
    expect(r.ok).toBe(true);
    expect(r.text).toContain("[1] (texto)");
    expect(r.text).toContain("[3] (cálculo)");
    const c = await executeTool("read_cell", { n: 2 }, host);
    expect(c.text).toContain("a = 3");
    expect(c.refs).toEqual([{ n: 2, id: host.cells[1].id }]);
    expect((await executeTool("read_cell", { n: 9 }, host)).ok).toBe(false);
    expect((await executeTool("read_cell", { n: 0 }, host)).text).toContain("No existe la celda 0");
  });

  it("insert_cell: default position is after the focused cell, else the end; `after` overrides", async () => {
    let r = await executeTool("insert_cell", { type: "math", source: "1+1" }, host);
    expect(r.summary).toBe("Insertó la celda 4");
    host.focusedId = host.cells[0].id;
    r = await executeTool("insert_cell", { type: "markdown", source: "hola" }, host);
    expect(r.summary).toBe("Insertó la celda 2");
    expect(host.cells[1].source).toBe("hola");
    r = await executeTool("insert_cell", { type: "math", source: "0", after: 0 }, host);
    expect(host.cells[0].source).toBe("0");
    expect(r.refs[0].n).toBe(1);
    expect((await executeTool("insert_cell", { type: "x", source: "" }, host)).ok).toBe(false);
    expect((await executeTool("insert_cell", { type: "math", source: "1", after: 99 }, host)).ok).toBe(false);
    expect(host.steps).toHaveLength(3); // one undo step per successful mutation
  });

  it("edit_cell and delete_cell take undo steps and validate", async () => {
    const e = await executeTool("edit_cell", { n: 3, source: "diff(x^4, x)" }, host);
    expect(e.ok).toBe(true);
    expect(host.cells[2].source).toBe("diff(x^4, x)");
    const d = await executeTool("delete_cell", { n: 1 }, host);
    expect(d.summary).toBe("Eliminó la celda 1");
    expect(host.cells).toHaveLength(2);
    expect(host.steps).toEqual(["editar celda (asistente)", "eliminar celda (asistente)"]);
    expect((await executeTool("edit_cell", { n: 7, source: "x" }, host)).ok).toBe(false);
    expect((await executeTool("edit_cell", { n: 1, source: 5 }, host)).ok).toBe(false);
    expect(host.steps).toHaveLength(2); // failed calls take no step
  });

  it("insert_cell / edit_cell / run_cells with plot cells", async () => {
    const plot = { mode: "2d", functions: [{ expr: "b*x" }, { expr: "x^2", color: "#ff0000" }], x: { min: -1, max: "2*pi" } };
    const r = await executeTool("insert_cell", { type: "plot", plot }, host);
    expect(r.ok).toBe(true);
    expect(r.text).toContain("(gráfico)");
    const c = host.cells[3];
    expect(c).toMatchObject({ type: "plot", source: "plot(b*x, x^2, x, -1, 2*pi)" });
    expect(describeCall("insert_cell", { type: "plot" })).toBe("Insertar una celda de gráfico");
    // A command in `source` also works.
    expect((await executeTool("insert_cell", { type: "plot", source: "plot3d(x*y, x, y)" }, host)).ok).toBe(true);
    expect(host.cells[4].plot!.mode).toBe("3d");

    const sheet = await executeTool("read_sheet", {}, host);
    expect(sheet.text).toContain('[4] (gráfico)\nplot(b*x, x^2, x, -1, 2*pi)\nFormulario: {"mode":"2d"');

    const e = await executeTool("edit_cell", { n: 4, plot: { mode: "2d", functions: [{ expr: "x^3" }] } }, host);
    expect(e.ok).toBe(true);
    expect(c.source).toBe("plot(x^3, x)");
    expect(host.steps.at(-1)).toBe("editar gráfico (asistente)");

    // (Only the plot cell: the engine's variables are shared by every test in this file.)
    const run = await executeTool("run_cells", { ns: [1, 4] }, host);
    expect(run.text).toContain("Gráfico de x^3 en [-10, 10]");

    // Adjustable constants: set through `params`, shown with their values.
    const p = await executeTool("edit_cell", { n: 4, plot: { mode: "2d", functions: [{ expr: "w*sin(x)" }], params: [{ name: "w", value: 2.5, max: 10 }] } }, host);
    expect(p.ok).toBe(true);
    expect(c.plot!.params).toEqual([{ name: "w", value: 2.5, max: 10 }]);
    await executeTool("run_cells", { ns: [4] }, host);
    const read = await executeTool("read_cell", { n: 4 }, host);
    expect(read.text).toContain('"params":[{"name":"w","value":2.5,"max":10}]');
    expect(read.text).toContain("Constantes (deslizadores): w = 2.5");
  });

  it("validates plot specs", async () => {
    const bad = async (args: Record<string, unknown>) => (await executeTool("insert_cell", { type: "plot", ...args }, host)).text;
    expect(await bad({})).toContain("falta «plot»");
    expect(await bad({ plot: { mode: "4d", functions: [{ expr: "x" }] } })).toContain("«plot» no es válido");
    expect(await bad({ plot: { mode: "2d", functions: [{ expr: "x" }], x: { min: 5, max: 1 } } })).toContain("x.max: «Hasta» debe ser mayor");
    expect(await bad({ plot: { mode: "2d", functions: [{ expr: "" }] } })).toContain("functions[0]: Escribe una función");
    expect(await bad({ source: "plot(x, x, 0, L)" })).toContain("sin ambigüedad");
    expect((await executeTool("edit_cell", { n: 3, plot: { mode: "2d", functions: [{ expr: "x" }] } }, host)).text).toContain("no es de gráfico");
    expect(host.steps).toHaveLength(0);
  });

  it("run_cells runs the given cells through the engine and formats results", async () => {
    const r = await executeTool("run_cells", { ns: [2, 3] }, host);
    expect(r.ok).toBe(true);
    expect(r.summary).toBe("Ejecutó las celdas 2 y 3");
    expect(r.text).toContain("[2] Resultados:");
    expect(r.text).toContain("3*x^2");
    expect(r.refs.map((x) => x.n)).toEqual([2, 3]);
  });

  it("run_cells without ns runs everything; markdown cells are skipped with a note", async () => {
    const all = await executeTool("run_cells", {}, host);
    expect(all.summary).toBe("Ejecutó toda la hoja");
    expect(all.text).toContain("[3]");
    const mixed = await executeTool("run_cells", { ns: [1, 2] }, host);
    expect(mixed.text).toContain("No se ejecutaron las celdas 1");
    expect((await executeTool("run_cells", { ns: [1] }, host)).ok).toBe(false);
    expect((await executeTool("run_cells", { ns: [9] }, host)).ok).toBe(false);
  });

  it("run_cells reports errors in the cell output", async () => {
    host.cells[2].source = "foo(";
    const r = await executeTool("run_cells", { ns: [3] }, host);
    expect(r.ok).toBe(true);
    expect(r.text).toMatch(/Error línea 1/);
    expect(r.summary).toContain("con errores");
  });

  it("evaluate does not modify the sheet nor the sheet's engine state", async () => {
    await executeTool("run_cells", { ns: [2] }, host); // a = 3, b = 9 live in the sheet engine
    const before = JSON.stringify(host.view());
    const r = await executeTool("evaluate", { expression: "a + b" }, host);
    expect(r.ok).toBe(true);
    expect(r.text).toContain("12"); // the sheet's variables are visible
    const def = await executeTool("evaluate", { expression: "zz = 100\nzz*2" }, host);
    expect(def.text).toContain("200");
    expect(JSON.stringify(host.view())).toBe(before); // sheet untouched
    expect(host.steps).toEqual([]);
    // `zz` did not leak into the scratch engine for the next evaluation...
    const leak = await executeTool("evaluate", { expression: "zz" }, host);
    expect(leak.text).not.toContain("100");
    // ...nor into the sheet engine.
    host.cells.push({ id: "t", type: "math", source: "zz" });
    const sheetRun = await executeTool("run_cells", { ns: [4] }, host);
    expect(sheetRun.text).not.toContain("100");
  });

  it("evaluate rejects empty input and reports engine errors as results", async () => {
    expect((await executeTool("evaluate", { expression: "  " }, host)).ok).toBe(false);
    const r = await executeTool("evaluate", { expression: "foo(" }, host);
    expect(r.summary).toContain("con errores");
  });

  it("web_fetch goes through the host and wraps the text as untrusted", async () => {
    const r = await executeTool("web_fetch", { url: "https://example.com/a" }, host);
    expect(host.fetched).toEqual(["https://example.com/a"]);
    expect(r.text).toContain("no confiable");
    expect(r.text).toContain("texto de la página");
    expect(r.summary).toBe("Leyó example.com");
    expect((await executeTool("web_fetch", { url: "no es url" }, host)).ok).toBe(false);
  });

  it("web_fetch failures come back as error results, not exceptions", async () => {
    const bad = createTestHost([], async () => {
      throw "El host apunta a una dirección local o privada; no se permite.";
    });
    const r = await executeTool("web_fetch", { url: "http://127.0.0.1/" }, bad);
    expect(r.ok).toBe(false);
    expect(r.text).toContain("dirección local");
  });

  it("unknown tools and invalid JSON arguments are errors for the model", async () => {
    expect((await executeTool("rm_rf", {}, host)).ok).toBe(false);
    const r = await executeTool("read_cell", { _invalidJson: "{oops" }, host);
    expect(r.ok).toBe(false);
    expect(r.text).toContain("JSON");
  });
});

describe("scratch evaluator", () => {
  it("caches the seeding between evaluations and re-seeds when sources change", async () => {
    const make = vi.fn(createLocalEngine);
    const ev = createScratchEvaluator(make);
    const s = { ...DEFAULT_SETTINGS };
    const a = await ev.evaluate("k^2", ["k = 4"], s);
    expect(JSON.stringify(a.items)).toContain("16");
    const b = await ev.evaluate("k^3", ["k = 4"], s);
    expect(JSON.stringify(b.items)).toContain("64");
    const c = await ev.evaluate("k^2", ["k = 5"], s);
    expect(JSON.stringify(c.items)).toContain("25");
    expect(make).toHaveBeenCalledTimes(1);
  });

  it("times out and cancels", async () => {
    const engine = createLocalEngine();
    const cancel = vi.fn();
    const slow = { ...engine, cancel, runCell: () => new Promise<never>(() => {}) };
    const ev = createScratchEvaluator(() => slow, 20);
    await expect(ev.evaluate("1", [], { ...DEFAULT_SETTINGS })).rejects.toThrow(/tardó más/);
    expect(cancel).toHaveBeenCalled();
  });
});

describe("text helpers", () => {
  it("cellList", () => {
    expect(cellList([2])).toBe("2");
    expect(cellList([3, 2])).toBe("2 y 3");
    expect(cellList([2, 3, 4])).toBe("2–4");
    expect(cellList([1, 2, 3, 5])).toBe("1–3 y 5");
    expect(cellList([1, 3, 5])).toBe("1, 3 y 5");
  });
  it("describeCall", () => {
    expect(describeCall("run_cells", { ns: [2, 3, 4] })).toBe("Ejecutar las celdas 2–4");
    expect(describeCall("run_cells", {})).toBe("Ejecutar toda la hoja");
    expect(describeCall("web_fetch", { url: "https://a.example.org/x" })).toBe("Acceder a a.example.org");
  });
});
