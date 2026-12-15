import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalEngine } from "../engine/local";
import { makeSheet, newCell } from "../sheet/model";
import { SheetSession } from "../sheet/session.svelte";
import { toasts, ui } from "../ui/state.svelte";
import { createAiHost, insertProposedCell, sheetContext } from "./aiHost.svelte";

function setup() {
  const s = new SheetSession(createLocalEngine());
  s.load(makeSheet("Hoja", [newCell("math", "a = 2"), newCell("markdown", "# t")]), null, false);
  return { s, host: createAiHost(s, createLocalEngine) };
}

beforeEach(() => {
  toasts.splice(0);
  ui.selectedId = null;
});

describe("assistant host", () => {
  it("every mutation is an undoable, unsaved edit", () => {
    const { s, host } = setup();
    const id = host.insertCell(1, "math", "a * 3", true);
    expect(s.sheet.cells[1]).toMatchObject({ id, source: "a * 3", isolated: true });
    expect(s.dirty).toBe(true);
    expect(s.history.undoLabel).toBe("insertar celda (asistente)");
    host.editCell(id, "a * 4");
    expect(s.history.undoLabel).toBe("editar celda (asistente)");
    host.deleteCell(id);
    expect(s.history.undoLabel).toBe("eliminar celda (asistente)");
    expect(() => host.editCell(id, "x")).toThrow("La celda ya no existe.");
    expect(() => host.deleteCell(id)).toThrow("La celda ya no existe.");
    s.undo();
    s.undo();
    expect(s.sheet.cells[1].source).toBe("a * 3");
  });

  it("runs cells and returns their outputs", async () => {
    const { s, host } = setup();
    const id = host.insertCell(1, "math", "a + 1");
    const all = await host.runCells(null);
    expect(all.map((r) => r.id)).toEqual([s.sheet.cells[0].id, id]);
    const one = await host.runCells([id]);
    expect(one[0].output!.items[0]).toMatchObject({ kind: "result" });
  });

  it("evaluates in a scratch engine without touching the sheet", async () => {
    const { s, host } = setup();
    const out = await host.evaluate("a^2");
    expect(JSON.stringify(out.items)).toContain("4");
    expect(s.dirty).toBe(false);
  });

  it("the view and context reflect the sheet and the selection", () => {
    const { s, host } = setup();
    ui.selectedId = s.sheet.cells[0].id;
    const v = host.view();
    expect(v.title).toBe("Hoja");
    expect(v.focusedId).toBe(s.sheet.cells[0].id);
    expect(sheetContext(s)).toContain("a = 2");
  });

  it("a proposed cell goes after the selected one, unrun", () => {
    const { s } = setup();
    ui.selectedId = s.sheet.cells[0].id;
    insertProposedCell(s, "nerdamer", "b = 1");
    expect(s.sheet.cells.map((c) => [c.type, c.source])).toEqual([["math", "a = 2"], ["math", "b = 1"], ["markdown", "# t"]]);
    ui.selectedId = null;
    insertProposedCell(s, "markdown-cell", "fin");
    expect(s.sheet.cells.at(-1)).toMatchObject({ type: "markdown", source: "fin" });
    expect(toasts.at(-1)!.text).toBe("Celda insertada (sin ejecutar).");
    expect(s.runs.outputs[s.sheet.cells[1].id]).toBeUndefined();
  });

  it("cancelRun stops a run in progress", async () => {
    const { s, host } = setup();
    await vi.waitFor(() => expect(s.runs.anyRunning).toBe(false)); // the run started by load
    vi.spyOn(s.runs, "stop");
    host.cancelRun!();
    expect(s.runs.stop).not.toHaveBeenCalled();
    s.runs.runAll();
    host.cancelRun!();
    expect(s.runs.stop).toHaveBeenCalledOnce();
  });
});
