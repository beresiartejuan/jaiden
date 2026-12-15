// The open sheet: its content, file path and unsaved state, the edits the user (or the assistant)
// makes to it, undo/redo and the execution of its cells. App.svelte renders it; file flows
// (app/fileActions) load and save it. See docs/ARCHITECTURE.md.
import { isKnownCellType, type Cell, type CellType, type MathEngine, type Sheet } from "../types";
import { flashCell, requestFocus, scrollToCell, showToast, ui } from "../ui/state.svelte";
import { EditHistory } from "./editHistory.svelte";
import { changedCellId, type SheetSnapshot } from "./history";
import { newCell, newSheet } from "./model";
import { SheetRuns } from "./runs.svelte";

export type RunMode = "stay" | "next" | "below";

export class SheetSession {
  sheet = $state<Sheet>(newSheet("Sin título"));
  path = $state<string | null>(null);
  dirty = $state(false);
  /** The sheet on screen is the (untouched) welcome sheet. */
  isWelcome = $state(false);
  /** Bumped on every user change (what the recovery snapshots compare against). Not reactive. */
  rev = 0;

  readonly runs: SheetRuns;
  readonly history: EditHistory;

  constructor(readonly engine: MathEngine) {
    this.runs = new SheetRuns(engine, () => this.sheet);
    this.history = new EditHistory(() => this.sheet);
  }

  /** Marks the sheet as changed (unsaved), which also schedules a recovery snapshot. */
  touch(): void {
    this.dirty = true;
    this.rev++;
  }

  /** Plain copy of the sheet (for saving and exporting). */
  snapshot(): Sheet {
    return $state.snapshot(this.sheet) as Sheet;
  }

  /** Replaces the sheet (new, opened, recovered) and runs it. */
  load(s: Sheet, path: string | null, dirty: boolean): void {
    this.runs.clear();
    this.history.reset(s.title);
    this.isWelcome = false;
    this.sheet = s;
    this.path = path;
    this.dirty = dirty;
    ui.selectedId = null;
    requestFocus(null);
    this.runs.runAll();
  }

  // ---------- Edits ----------

  /** The title input already changed `sheet.title`. */
  editTitle(): void {
    this.history.beginEdit("title", "cambiar título");
    this.touch();
  }

  editSource(cell: Cell, source: string): void {
    this.history.beginEdit(cell.id, "editar celda");
    cell.source = source;
    this.touch();
  }

  insertCell(index: number, type: CellType, source = "", label = "añadir celda"): string {
    this.history.record(label);
    const c = newCell(type, source);
    this.sheet.cells.splice(index, 0, c);
    this.touch();
    requestFocus(c.id);
    return c.id;
  }

  moveCell(i: number, dir: -1 | 1): void {
    const cells = this.sheet.cells;
    const j = i + dir;
    if (j < 0 || j >= cells.length) return;
    this.history.record("mover celda");
    const [c] = cells.splice(i, 1);
    cells.splice(j, 0, c);
    this.touch();
  }

  toggleIsolated(c: Cell): void {
    if (c.type !== "math") return;
    this.history.record(c.isolated ? "dejar de aislar celda" : "aislar celda");
    if (c.isolated) delete c.isolated;
    else c.isolated = true;
    this.runs.markStaleFrom(c.id);
    this.touch();
  }

  toggleType(c: Cell): void {
    if (!isKnownCellType(c.type)) return;
    this.history.record("cambiar tipo de celda");
    c.type = c.type === "math" ? "markdown" : "math";
    delete c.isolated;
    this.runs.forget(c.id);
    this.touch();
    requestFocus(c.id);
  }

  /** Deletes the cell and offers "Deshacer" in the toast. */
  deleteCell(i: number): void {
    const step = this.history.record("eliminar celda");
    const cells = this.sheet.cells;
    const [c] = cells.splice(i, 1);
    this.runs.forget(c.id);
    this.touch();
    const n = cells[Math.min(i, cells.length - 1)];
    requestFocus(n ? n.id : null);
    showToast("Celda eliminada.", "info", 7000, {
      label: "Deshacer",
      run: () => {
        if (this.history.topId === step) this.undo();
        else showToast("Ya no se puede deshacer esa eliminación.", "info", 2500);
      },
    });
  }

  duplicateCell(i: number): void {
    const c = this.sheet.cells[i];
    const id = this.insertCell(i + 1, c.type as CellType, c.source, "duplicar celda");
    const copy = this.sheet.cells.find((x) => x.id === id);
    if (copy && c.isolated) copy.isolated = true;
    if (copy && c.extra) copy.extra = structuredClone($state.snapshot(c.extra));
  }

  /** Ctrl/Shift/Alt+Enter in cell `i`: run it, then stay, go to the next cell or insert one below. */
  run(i: number, mode: RunMode): void {
    const c = this.sheet.cells[i];
    if (c.type === "math") this.runs.runCell(c.id);
    if (mode === "below") this.insertCell(i + 1, "math");
    else if (mode === "next") this.focusNext(i);
  }

  /** Focuses the cell after `i`, inserting one at the end if there is none. */
  focusNext(i: number): void {
    const n = this.sheet.cells[i + 1];
    if (n) requestFocus(n.id);
    else this.insertCell(i + 1, "math");
  }

  // ---------- Undo / redo ----------

  undo(): boolean {
    const step = this.history.undo();
    if (!step) return false;
    this.#restore(step.state, step.from);
    showToast(`Deshecho: ${step.label}.`, "info", 1800);
    return true;
  }

  redo(): boolean {
    const step = this.history.redo();
    if (!step) return false;
    this.#restore(step.state, step.from);
    showToast(`Rehecho: ${step.label}.`, "info", 1800);
    return true;
  }

  #restore(to: SheetSnapshot, from: SheetSnapshot): void {
    this.sheet.title = to.title;
    this.sheet.cells = to.cells.map((c) => ({ ...c }));
    const was = new Map(from.cells.map((c) => [c.id, !!c.isolated]));
    for (const c of to.cells) if (was.has(c.id) && was.get(c.id) !== !!c.isolated) this.runs.markStaleFrom(c.id);
    const ids = new Set(to.cells.map((c) => c.id));
    for (const id of Object.keys(this.runs.outputs)) if (!ids.has(id)) this.runs.forget(id);
    this.touch();
    const id = changedCellId(from, to);
    if (id) {
      ui.selectedId = id;
      flashCell(id, 1200);
      scrollToCell(id, "nearest");
    }
  }
}
