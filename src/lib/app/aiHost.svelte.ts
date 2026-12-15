// The assistant's view of, and hands on, the open sheet (the ToolHost of ai/tools.ts).
// Every mutation takes an undo step and marks the sheet dirty, exactly like a user edit, so
// Ctrl+Z reverts it. `evaluate` runs in a separate scratch engine and never touches the sheet
// or its engine.
import { aiWebFetch } from "../ai/api";
import { serializeSheet } from "../ai/context";
import { createScratchEvaluator } from "../ai/evaluate";
import type { CodeBlockKind } from "../ai/prompt";
import type { SheetView, ToolHost } from "../ai/tools";
import { newCell, newPlotCell } from "../sheet/model";
import { specToCommand } from "../sheet/plotSpec";
import type { SheetSession } from "../sheet/session.svelte";
import { isRunnableCell, type CellOutput, type MathEngine, type Sheet } from "../types";
import { flashCell, requestFocus, scrollToCell, showToast, ui } from "../ui/state.svelte";

/** What the assistant sees: the sheet, its outputs and the selected cell (plain copies). */
export function sheetView(s: SheetSession): SheetView {
  const sheet = $state.snapshot(s.sheet) as Sheet;
  return {
    title: sheet.title,
    imaginaryUnit: sheet.settings.imaginaryUnit,
    cells: sheet.cells,
    outputs: $state.snapshot(s.runs.outputs) as Record<string, CellOutput>,
    focusedId: ui.selectedId,
  };
}

/** The sheet as text for the assistant's system prompt. */
export const sheetContext = (s: SheetSession): string => serializeSheet(sheetView(s));

export function createAiHost(s: SheetSession, makeScratchEngine: () => MathEngine): ToolHost {
  const scratch = createScratchEvaluator(makeScratchEngine);
  const mathCells = () => s.sheet.cells.filter((c) => c.type === "math");
  const runnableCells = () => s.sheet.cells.filter(isRunnableCell);
  return {
    view: () => sheetView(s),
    insertCell(index, type, source, isolated, plot) {
      s.history.record("insertar celda (asistente)");
      const c = type === "plot" ? newPlotCell(plot!, s.sheet.settings) : newCell(type, source);
      if (isolated) c.isolated = true;
      s.sheet.cells.splice(index, 0, c);
      s.touch();
      flashCell(c.id);
      return c.id;
    },
    editCell(id, source) {
      const c = s.sheet.cells.find((x) => x.id === id);
      if (!c) throw new Error("La celda ya no existe.");
      s.history.record("editar celda (asistente)");
      c.source = source;
      s.touch();
      flashCell(id);
    },
    editPlot(id, spec) {
      const c = s.sheet.cells.find((x) => x.id === id);
      if (!c || c.type !== "plot") throw new Error("La celda ya no existe.");
      s.history.record("editar gráfico (asistente)");
      c.plot = spec;
      c.source = specToCommand(spec, s.sheet.settings);
      s.touch();
      flashCell(id);
    },
    deleteCell(id) {
      const i = s.sheet.cells.findIndex((x) => x.id === id);
      if (i < 0) throw new Error("La celda ya no existe.");
      s.history.record("eliminar celda (asistente)");
      s.sheet.cells.splice(i, 1);
      s.runs.forget(id);
      s.touch();
    },
    async runCells(ids) {
      const g = s.runs.generation;
      const targets = ids ?? runnableCells().map((c) => c.id);
      if (ids === null) await s.runs.runAll();
      else for (const id of ids) await s.runs.runCell(id);
      if (g !== s.runs.generation) throw new Error("La ejecución se detuvo antes de terminar.");
      const outputs = s.runs.outputs;
      return targets.map((id) => ({ id, output: outputs[id] ? ($state.snapshot(outputs[id]) as CellOutput) : undefined }));
    },
    evaluate: (expr) =>
      scratch.evaluate(
        expr,
        mathCells().map((c) => ({ source: c.source, isolated: !!c.isolated })),
        $state.snapshot(s.sheet.settings) as Sheet["settings"],
      ),
    webFetch: aiWebFetch,
    settings: () => $state.snapshot(s.sheet.settings) as Sheet["settings"],
    cancelRun() {
      scratch.cancel();
      if (s.runs.anyRunning) s.runs.stop();
    },
  };
}

/** Inserts a cell proposed in the chat after the selected one (or at the end). Never runs it. */
export function insertProposedCell(s: SheetSession, kind: CodeBlockKind, code: string): void {
  const cells = s.sheet.cells;
  const sel = ui.selectedId ? cells.findIndex((c) => c.id === ui.selectedId) : -1;
  const at = sel >= 0 ? sel + 1 : cells.length;
  const id = s.insertCell(at, kind === "nerdamer" ? "math" : "markdown", code, "insertar celda del asistente");
  flashCell(id);
  showToast("Celda insertada (sin ejecutar).", "success", 2000);
}

/** Focuses, highlights and scrolls to a cell referenced in the chat. */
export function revealCell(s: SheetSession, id: string): void {
  if (!s.sheet.cells.some((c) => c.id === id)) return;
  requestFocus(id);
  flashCell(id, 1200);
  scrollToCell(id, "center");
}
