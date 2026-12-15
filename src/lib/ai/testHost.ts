// In-memory ToolHost over the in-thread engine, for tests only (never imported by the app).
import { createLocalEngine } from "../engine/local";
import { runParams } from "../sheet/plotSpec";
import { newCell, newPlotCell } from "../sheet/model";
import { parsePlotCommand, specToCommand } from "../sheet/plotSpec";
import { DEFAULT_SETTINGS, isRunnableCell, type Cell, type CellOutput } from "../types";
import { createScratchEvaluator } from "./evaluate";
import type { SheetView, ToolHost } from "./tools";

export interface TestHost extends ToolHost {
  cells: Cell[];
  outputs: Record<string, CellOutput | undefined>;
  focusedId: string | null;
  /** Labels of the undo steps taken, in order (what app/aiHost records). */
  steps: string[];
  fetched: string[];
  cancelled: number;
}

export function createTestHost(initial: ["math" | "markdown" | "plot", string][], web: (url: string) => Promise<string> = async () => "texto de la página"): TestHost {
  const engine = createLocalEngine();
  const scratch = createScratchEvaluator(() => createLocalEngine());
  const settings = { ...DEFAULT_SETTINGS };
  const host: TestHost = {
    cells: initial.map(([t, s]) => (t === "plot" ? newPlotCell(parsePlotCommand(s)!, settings) : newCell(t, s))),
    settings: () => settings,
    outputs: {},
    focusedId: null,
    steps: [],
    fetched: [],
    cancelled: 0,
    view(): SheetView {
      return {
        title: "Hoja de prueba",
        imaginaryUnit: "i",
        cells: structuredClone(host.cells),
        outputs: structuredClone(host.outputs),
        focusedId: host.focusedId,
      };
    },
    insertCell(index, type, source, isolated, plot) {
      host.steps.push("insertar celda (asistente)");
      const c = type === "plot" ? newPlotCell(plot!, settings) : newCell(type, source);
      if (isolated) c.isolated = true;
      host.cells.splice(index, 0, c);
      return c.id;
    },
    editCell(id, source) {
      const c = host.cells.find((x) => x.id === id);
      if (!c) throw new Error("La celda ya no existe.");
      host.steps.push("editar celda (asistente)");
      c.source = source;
    },
    editPlot(id, spec) {
      const c = host.cells.find((x) => x.id === id);
      if (!c) throw new Error("La celda ya no existe.");
      host.steps.push("editar gráfico (asistente)");
      c.plot = spec;
      c.source = specToCommand(spec, settings);
    },
    deleteCell(id) {
      const i = host.cells.findIndex((x) => x.id === id);
      if (i < 0) throw new Error("La celda ya no existe.");
      host.steps.push("eliminar celda (asistente)");
      host.cells.splice(i, 1);
      delete host.outputs[id];
    },
    async runCells(ids) {
      if (ids === null) engine.reset();
      const targets = ids ?? host.cells.filter(isRunnableCell).map((c) => c.id);
      for (const id of targets) {
        const c = host.cells.find((x) => x.id === id);
        const opts = c?.type === "plot" && c.plot ? { params: runParams(c.plot) } : { isolated: !!c?.isolated };
        if (c) host.outputs[id] = await engine.runCell(c.source, settings, opts);
      }
      return targets.map((id) => ({ id, output: host.outputs[id] }));
    },
    evaluate: (expr) =>
      scratch.evaluate(
        expr,
        host.cells.filter((c) => c.type === "math").map((c) => ({ source: c.source, isolated: !!c.isolated })),
        settings,
      ),
    webFetch: async (url) => {
      host.fetched.push(url);
      return web(url);
    },
    cancelRun() {
      host.cancelled++;
    },
  };
  return host;
}
