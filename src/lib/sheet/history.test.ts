import { describe, expect, it } from "vitest";
import { changedCellId, sameSnapshot, SheetHistory, snapshotOf } from "./history";
import type { Cell } from "../types";

const cell = (id: string, source = "", type: Cell["type"] = "math"): Cell => ({ id, type, source });
const snap = (title: string, ...cells: Cell[]) => snapshotOf(title, cells);

describe("SheetHistory", () => {
  it("undo and redo walk the stack", () => {
    const h = new SheetHistory();
    const s0 = snap("a", cell("1"));
    const s1 = snap("a", cell("1"), cell("2"));
    const s2 = snap("a", cell("1"), cell("2"), cell("3"));
    h.push("añadir celda", s0);
    h.push("añadir celda", s1);
    expect(h.canUndo).toBe(true);
    expect(h.canRedo).toBe(false);
    expect(h.undoLabel).toBe("añadir celda");

    const u1 = h.undo(s2)!;
    expect(u1.state).toEqual(s1);
    const u2 = h.undo(u1.state)!;
    expect(u2.state).toEqual(s0);
    expect(h.undo(u2.state)).toBeNull();
    expect(h.canRedo).toBe(true);

    const r1 = h.redo(u2.state)!;
    expect(r1.state).toEqual(s1);
    const r2 = h.redo(r1.state)!;
    expect(r2.state).toEqual(s2);
    expect(h.redo(r2.state)).toBeNull();
  });

  it("a new operation clears redo", () => {
    const h = new SheetHistory();
    h.push("a", snap("t"));
    h.undo(snap("t", cell("1")));
    expect(h.canRedo).toBe(true);
    h.push("b", snap("t"));
    expect(h.canRedo).toBe(false);
    expect(h.redoLabel).toBeNull();
  });

  it("is capped, dropping the oldest steps", () => {
    const h = new SheetHistory(5);
    for (let i = 0; i < 12; i++) h.push(`op${i}`, snap(`t${i}`));
    expect(h.size).toBe(5);
    expect(h.undoLabel).toBe("op11");
    let last = "";
    let cur = snap("x");
    for (let s = h.undo(cur); s; s = h.undo(cur)) {
      cur = s.state;
      last = s.label;
    }
    expect(last).toBe("op7");
  });

  it("ids identify the top step and labels follow undo/redo", () => {
    const h = new SheetHistory();
    const id = h.push("eliminar celda", snap("t"));
    expect(h.topId).toBe(id);
    h.push("mover celda", snap("t"));
    expect(h.topId).not.toBe(id);
    const u = h.undo(snap("t"))!;
    expect(u.label).toBe("mover celda");
    expect(h.redoLabel).toBe("mover celda");
    expect(h.undoLabel).toBe("eliminar celda");
    expect(h.topId).toBe(id);
  });

  it("clear empties both stacks", () => {
    const h = new SheetHistory();
    h.push("a", snap("t"));
    h.undo(snap("t"));
    h.clear();
    expect(h.canUndo || h.canRedo).toBe(false);
    expect(h.topId).toBeNull();
  });

  it("snapshots are deep copies", () => {
    const cells = [cell("1", "x")];
    const s = snapshotOf("t", cells);
    cells[0].source = "changed";
    expect(s.cells[0].source).toBe("x");
  });
});

describe("sameSnapshot / changedCellId", () => {
  it("compares title, ids, types and sources", () => {
    expect(sameSnapshot(snap("a", cell("1", "x")), snap("a", cell("1", "x")))).toBe(true);
    expect(sameSnapshot(snap("a", cell("1", "x")), snap("b", cell("1", "x")))).toBe(false);
    expect(sameSnapshot(snap("a", cell("1", "x")), snap("a", cell("1", "y")))).toBe(false);
    expect(sameSnapshot(snap("a", cell("1", "x")), snap("a", cell("1", "x", "markdown")))).toBe(false);
    expect(sameSnapshot(snap("a", cell("1")), snap("a", cell("1"), cell("2")))).toBe(false);
  });

  it("points at the restored, edited or moved cell", () => {
    const a = snap("t", cell("1"), cell("2"), cell("3"));
    // restored cell (undo of a delete)
    expect(changedCellId(snap("t", cell("1"), cell("3")), a)).toBe("2");
    // edited
    expect(changedCellId(a, snap("t", cell("1"), cell("2", "x"), cell("3")))).toBe("2");
    // swapped
    expect(changedCellId(a, snap("t", cell("1"), cell("3"), cell("2")))).toBe("3");
    // removed (undo of an insert): the neighbour that took its place
    expect(changedCellId(a, snap("t", cell("1"), cell("3")))).toBe("3");
    expect(changedCellId(a, snap("t", cell("1"), cell("2")))).toBe("2");
    // title only
    expect(changedCellId(a, snap("otro", ...a.cells))).toBeNull();
  });
});
