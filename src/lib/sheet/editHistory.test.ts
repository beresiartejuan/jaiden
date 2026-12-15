import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EDIT_PAUSE_MS, EditHistory } from "./editHistory.svelte";
import type { Cell } from "../types";

const cell = (id: string, source = ""): Cell => ({ id, type: "math", source });

function setup(title = "Hoja", cells: Cell[] = [cell("a", "1"), cell("b", "2")]) {
  const sheet = { title, cells };
  return { sheet, h: new EditHistory(() => sheet) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("EditHistory", () => {
  it("groups consecutive edits of one cell into one step after the pause", () => {
    const { sheet, h } = setup();
    h.beginEdit("a", "editar celda");
    sheet.cells[0].source = "12";
    h.beginEdit("a", "editar celda");
    sheet.cells[0].source = "123";
    expect(h.canUndo).toBe(true); // the pending edit counts
    expect(h.undoLabel).toBe("editar celda");
    vi.advanceTimersByTime(EDIT_PAUSE_MS);
    const step = h.undo()!;
    expect(step.label).toBe("editar celda");
    expect(step.state.cells[0].source).toBe("1");
    expect(step.from.cells[0].source).toBe("123");
    expect(h.undo()).toBeNull();
  });

  it("each pause starts a new step", () => {
    const { sheet, h } = setup();
    h.beginEdit("a", "editar celda");
    sheet.cells[0].source = "12";
    vi.advanceTimersByTime(EDIT_PAUSE_MS);
    h.beginEdit("a", "editar celda");
    sheet.cells[0].source = "123";
    vi.advanceTimersByTime(EDIT_PAUSE_MS - 1);
    expect(h.undo()!.state.cells[0].source).toBe("12"); // undo flushes the pending edit first
    expect(h.undo()!.state.cells[0].source).toBe("1");
  });

  it("editing another target commits the previous edit", () => {
    const { sheet, h } = setup();
    h.beginEdit("a", "editar celda");
    sheet.cells[0].source = "x";
    h.beginEdit("b", "editar celda");
    sheet.cells[1].source = "y";
    h.flush();
    expect(h.undo()!.state.cells.map((c) => c.source)).toEqual(["x", "2"]);
    expect(h.undo()!.state.cells.map((c) => c.source)).toEqual(["1", "2"]);
  });

  it("an edit that changed nothing leaves no step", () => {
    const { h } = setup();
    h.beginEdit("a", "editar celda");
    h.flush();
    expect(h.canUndo).toBe(false);
  });

  it("title edits compare against the last committed title (the input changes it first)", () => {
    const { sheet, h } = setup("Viejo");
    sheet.title = "Nuevo"; // bind:value already applied
    h.beginEdit("title", "cambiar título");
    h.flush();
    const step = h.undo()!;
    expect(step.label).toBe("cambiar título");
    expect(step.state.title).toBe("Viejo");
    expect(step.from.title).toBe("Nuevo");
  });

  it("record takes a structural step, returns its id and clears redo", () => {
    const { sheet, h } = setup();
    const id = h.record("añadir celda");
    expect(h.topId).toBe(id);
    sheet.cells.push(cell("c"));
    h.undo();
    expect(h.canRedo).toBe(true);
    expect(h.redoLabel).toBe("añadir celda");
    h.record("mover celda");
    expect(h.canRedo).toBe(false);
  });

  it("starting a text edit drops the redo stack", () => {
    const { sheet, h } = setup();
    h.record("añadir celda");
    sheet.cells.push(cell("c"));
    h.undo();
    h.beginEdit("a", "editar celda");
    expect(h.canRedo).toBe(false);
  });

  it("undo then redo returns to the state that was left", () => {
    const { sheet, h } = setup();
    h.record("añadir celda");
    sheet.cells.push(cell("c"));
    const u = h.undo()!;
    sheet.cells = u.state.cells;
    const r = h.redo()!;
    expect(r.label).toBe("añadir celda");
    expect(r.state.cells.map((c) => c.id)).toEqual(["a", "b", "c"]);
  });

  it("after undo, a title edit compares against the restored title", () => {
    const { sheet, h } = setup("A");
    h.record("cambiar título");
    sheet.title = "B";
    const u = h.undo()!;
    sheet.title = u.state.title; // the session restores it
    sheet.title = "C";
    h.beginEdit("title", "cambiar título");
    h.flush();
    expect(h.undo()!.state.title).toBe("A");
  });

  it("reset forgets everything", () => {
    const { sheet, h } = setup();
    h.record("añadir celda");
    h.beginEdit("a", "editar celda");
    sheet.cells[0].source = "zz";
    h.reset("Otra");
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.undoLabel).toBeNull();
    vi.advanceTimersByTime(EDIT_PAUSE_MS); // the old timer does not commit anything
    expect(h.canUndo).toBe(false);
  });

  describe("structuralPending", () => {
    it("is set by a structural record, undo and redo, and cleared by the next text edit", () => {
      const { sheet, h } = setup();
      expect(h.structuralPending).toBe(false);
      h.record("eliminar celda");
      sheet.cells.pop();
      expect(h.structuralPending).toBe(true);
      h.undo();
      expect(h.structuralPending).toBe(true);
      h.redo();
      expect(h.structuralPending).toBe(true);
      h.beginEdit("a", "editar celda");
      expect(h.structuralPending).toBe(false);
      h.record("duplicar celda");
      expect(h.structuralPending).toBe(true);
    });
    it("typing makes a text step, not a structural one; undoing it keeps the sheet in charge", () => {
      const { sheet, h } = setup();
      h.beginEdit("a", "editar celda");
      sheet.cells[0].source = "9";
      expect(h.structuralPending).toBe(false);
      h.undo();
      expect(h.structuralPending).toBe(true);
    });
    it("settle() and reset() clear it", () => {
      const { h } = setup();
      h.record("mover celda");
      h.settle();
      expect(h.structuralPending).toBe(false);
      h.record("mover celda");
      h.reset("Hoja");
      expect(h.structuralPending).toBe(false);
    });
  });
});
