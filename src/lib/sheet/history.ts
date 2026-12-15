// Sheet-level undo/redo: a bounded stack of snapshots of the sheet structure.
// Pure (no Svelte, no DOM) so it can be tested on its own. See docs/ARCHITECTURE.md.
import type { Cell } from "../types";
import { cloneSpec, sameSpec } from "./plotSpec";

/** What gets restored: the title and the cell list (id, type, source, plot spec). */
export interface SheetSnapshot {
  title: string;
  cells: Cell[];
}

export const HISTORY_LIMIT = 100;

/** Deep copy of the parts of a sheet that history tracks (works on $state proxies too). */
export function snapshotOf(title: string, cells: readonly Cell[]): SheetSnapshot {
  return {
    title,
    cells: cells.map((c) => {
      const copy: Cell = { id: c.id, type: c.type, source: c.source };
      if (c.isolated) copy.isolated = true;
      if (c.plot) copy.plot = cloneSpec(c.plot);
      if (c.extra) copy.extra = structuredClone(c.extra);
      return copy;
    }),
  };
}

export function sameSnapshot(a: SheetSnapshot, b: SheetSnapshot): boolean {
  return (
    a.title === b.title &&
    a.cells.length === b.cells.length &&
    a.cells.every((c, i) => sameCell(c, b.cells[i]))
  );
}

/** Same id and same content (type, source, isolation and plot spec). */
function sameCell(a: Cell, b: Cell): boolean {
  return a.id === b.id && a.type === b.type && a.source === b.source && !!a.isolated === !!b.isolated && sameSpec(a.plot, b.plot);
}

/**
 * Id of the cell the user should look at after going from `from` to `to`: the first cell of `to`
 * that is new or different; if cells were only removed, the neighbour of the removal point.
 * null when only the title changed (or there are no cells).
 */
export function changedCellId(from: SheetSnapshot, to: SheetSnapshot): string | null {
  const old = new Map(from.cells.map((c) => [c.id, c]));
  const moved = from.cells.length === to.cells.length && to.cells.some((c, i) => c.id !== from.cells[i].id);
  for (const [i, c] of to.cells.entries()) {
    const o = old.get(c.id);
    if (!o || !sameCell(o, c)) return c.id;
    if (moved && from.cells[i].id !== c.id) return c.id;
  }
  if (to.cells.length < from.cells.length) {
    const at = from.cells.findIndex((c, i) => to.cells[i]?.id !== c.id);
    const n = to.cells[Math.min(at < 0 ? to.cells.length - 1 : at, to.cells.length - 1)];
    return n ? n.id : null;
  }
  return null;
}

interface Entry {
  id: number;
  label: string;
  snap: SheetSnapshot;
}

export interface Step {
  /** State to restore. */
  state: SheetSnapshot;
  /** Human label of the operation that was undone/redone ("eliminar celda"). */
  label: string;
}

/** Linear undo/redo history. `push` records the state BEFORE an operation. */
export class SheetHistory {
  private past: Entry[] = [];
  private future: Entry[] = [];
  private nextId = 1;

  constructor(private readonly limit = HISTORY_LIMIT) {}

  /** Records `before` as the state prior to the operation `label`. Clears the redo stack. Returns the entry id. */
  push(label: string, before: SheetSnapshot): number {
    const id = this.nextId++;
    this.past.push({ id, label, snap: before });
    if (this.past.length > this.limit) this.past.splice(0, this.past.length - this.limit);
    this.future = [];
    return id;
  }

  /** Steps back. `current` is stored so that redo can return to it. */
  undo(current: SheetSnapshot): Step | null {
    const e = this.past.pop();
    if (!e) return null;
    this.future.push({ id: e.id, label: e.label, snap: current });
    return { state: e.snap, label: e.label };
  }

  redo(current: SheetSnapshot): Step | null {
    const e = this.future.pop();
    if (!e) return null;
    this.past.push({ id: e.id, label: e.label, snap: current });
    return { state: e.snap, label: e.label };
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }
  get undoLabel(): string | null {
    return this.past.at(-1)?.label ?? null;
  }
  get redoLabel(): string | null {
    return this.future.at(-1)?.label ?? null;
  }
  /** Id of the operation that undo would revert (to tie a toast action to one specific step). */
  get topId(): number | null {
    return this.past.at(-1)?.id ?? null;
  }
  get size(): number {
    return this.past.length;
  }

  /** Forgets the redo stack (an edit is in progress, so what was undone can no longer be redone). */
  dropRedo(): void {
    this.future = [];
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }
}
