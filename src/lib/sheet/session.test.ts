import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalEngine } from "../engine/local";
import { toasts, ui } from "../ui/state.svelte";
import { makeSheet, newCell } from "./model";
import { SheetSession } from "./session.svelte";
import type { Cell } from "../types";

function setup(sources: [Cell["type"], string][] = [["math", "a = 1"], ["math", "a + 1"], ["markdown", "# t"]]) {
  const s = new SheetSession(createLocalEngine());
  s.load(makeSheet("Hoja", sources.map(([t, src]) => ({ ...newCell("math", src), type: t }))), "/x/hoja.jaiden", false);
  return s;
}
const sources = (s: SheetSession) => s.sheet.cells.map((c) => c.source);
const settle = async (s: SheetSession) => {
  await vi.waitFor(() => expect(s.runs.anyRunning).toBe(false));
};

beforeEach(() => toasts.splice(0));

describe("SheetSession", () => {
  it("load replaces the sheet, resets undo and runs every math cell", async () => {
    const s = setup();
    expect(s.path).toBe("/x/hoja.jaiden");
    expect(s.dirty).toBe(false);
    expect(s.history.canUndo).toBe(false);
    await settle(s);
    const [a, b] = s.sheet.cells;
    expect(s.runs.outputs[b.id].items[0]).toMatchObject({ kind: "result" });
    expect(s.runs.counters[a.id]).toBe(1);
  });

  it("deleting a cell leaves a structural step pending until the user types; echoes of the editor do not count", () => {
    const s = setup();
    s.deleteCell(0);
    expect(s.history.structuralPending).toBe(true);
    s.editSource(s.sheet.cells[0], s.sheet.cells[0].source); // echo of a programmatic change
    expect(s.history.structuralPending).toBe(true);
    s.undo();
    expect(s.history.structuralPending).toBe(true);
    s.editSource(s.sheet.cells[0], "z = 1");
    expect(s.history.structuralPending).toBe(false);
  });

  it("every edit marks the sheet dirty and bumps rev", () => {
    const s = setup();
    const rev = s.rev;
    s.editSource(s.sheet.cells[0], "a = 2");
    expect(s.dirty).toBe(true);
    expect(s.rev).toBe(rev + 1);
    s.sheet.title = "Otra";
    s.editTitle();
    expect(s.rev).toBe(rev + 2);
  });

  it("insert / move / duplicate / delete are undoable steps", () => {
    const s = setup();
    s.insertCell(1, "math", "z");
    expect(sources(s)).toEqual(["a = 1", "z", "a + 1", "# t"]);
    expect(ui.focusId).toBe(s.sheet.cells[1].id);
    s.moveCell(1, 1);
    expect(sources(s)).toEqual(["a = 1", "a + 1", "z", "# t"]);
    s.moveCell(0, -1); // out of range: nothing
    s.duplicateCell(0);
    expect(sources(s)).toEqual(["a = 1", "a = 1", "a + 1", "z", "# t"]);
    s.deleteCell(4);
    expect(sources(s)).toEqual(["a = 1", "a = 1", "a + 1", "z"]);
    expect(s.history.undoLabel).toBe("eliminar celda");
    for (const label of ["eliminar celda", "duplicar celda", "mover celda", "añadir celda"]) {
      expect(s.undo()).toBe(true);
      expect(toasts.at(-1)!.text).toBe(`Deshecho: ${label}.`);
    }
    expect(sources(s)).toEqual(["a = 1", "a + 1", "# t"]);
    expect(s.undo()).toBe(false);
    expect(s.redo()).toBe(true);
    expect(sources(s)).toEqual(["a = 1", "z", "a + 1", "# t"]);
  });

  it("duplicate copies the isolated flag and unknown keys", () => {
    const s = setup();
    const c = s.sheet.cells[0];
    c.isolated = true;
    c.extra = { color: "red" };
    s.duplicateCell(0);
    const copy = s.sheet.cells[1];
    expect(copy.id).not.toBe(c.id);
    expect(copy.isolated).toBe(true);
    expect(copy.extra).toEqual({ color: "red" });
  });

  it("delete offers Deshacer only while it is still the last step", () => {
    const s = setup();
    s.deleteCell(0);
    const undoDelete = toasts.at(-1)!.action!;
    s.insertCell(0, "markdown");
    undoDelete.run();
    expect(toasts.at(-1)!.text).toBe("Ya no se puede deshacer esa eliminación.");
    s.undo(); // the insert
    toasts.splice(0);
    s.deleteCell(0);
    toasts.at(-1)!.action!.run();
    expect(toasts.at(-1)!.text).toBe("Deshecho: eliminar celda.");
  });

  it("deleting a cell drops its output and focuses the next one", async () => {
    const s = setup();
    await settle(s);
    const [a, b] = s.sheet.cells;
    s.deleteCell(0);
    expect(s.runs.outputs[a.id]).toBeUndefined();
    expect(ui.focusId).toBe(b.id);
  });

  it("undoing an insert drops the outputs of cells that no longer exist", async () => {
    const s = setup();
    const id = s.insertCell(0, "math", "5");
    s.runs.runCell(id);
    await settle(s);
    expect(s.runs.outputs[id]).toBeDefined();
    s.undo();
    expect(s.runs.outputs[id]).toBeUndefined();
  });

  it("toggling the type forgets the output; isolating marks later outputs stale", async () => {
    const s = setup();
    await settle(s);
    const [a, b] = s.sheet.cells;
    s.toggleIsolated(a);
    expect(a.isolated).toBe(true);
    expect(s.runs.isStale(a)).toBe(true);
    expect(s.runs.isStale(b)).toBe(true);
    s.toggleType(b);
    expect(b.type).toBe("markdown");
    expect(s.runs.outputs[b.id]).toBeUndefined();
    s.toggleType(b);
    s.toggleIsolated(s.sheet.cells[2]); // markdown: ignored
    expect(s.history.undoLabel).toBe("cambiar tipo de celda");
  });

  it("undoing an isolation change marks the outputs from that cell on stale", async () => {
    const s = setup();
    const [a, b] = s.sheet.cells;
    s.toggleIsolated(b);
    s.runs.runAll();
    await settle(s);
    expect(s.runs.isStale(b)).toBe(false);
    s.undo();
    expect(s.sheet.cells[1].isolated).toBeUndefined();
    expect(s.runs.isStale(s.sheet.cells[0])).toBe(false);
    expect(s.runs.isStale(s.sheet.cells[1])).toBe(true);
    expect(s.sheet.cells[0].id).toBe(a.id);
  });

  it("undo selects the cell that changed", () => {
    const s = setup();
    const c = s.sheet.cells[1];
    s.editSource(c, "a + 2");
    s.history.flush();
    s.undo();
    expect(ui.selectedId).toBe(c.id);
    expect(ui.flashId).toBe(c.id);
    expect(s.sheet.cells[1].source).toBe("a + 1");
  });

  it("run modes: stay, next (inserting at the end) and below", () => {
    const s = setup([["math", "1"], ["math", "2"]]);
    s.run(0, "next");
    expect(ui.focusId).toBe(s.sheet.cells[1].id);
    s.run(1, "next");
    expect(s.sheet.cells).toHaveLength(3);
    s.run(0, "below");
    expect(sources(s)).toEqual(["1", "", "2", ""]);
    expect(ui.focusId).toBe(s.sheet.cells[1].id);
  });
});
