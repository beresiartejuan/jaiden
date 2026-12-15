// The open sheet: its content, file path and unsaved state, the edits the user (or the assistant)
// makes to it, undo/redo and the execution of its cells. App.svelte renders it; file flows
// (app/fileActions) load and save it. See docs/ARCHITECTURE.md.
import { isKnownCellType, isRunnableCell, type Cell, type CellType, type MathEngine, type PlotSpec, type Sheet } from "../types";
import { flashCell, requestFocus, scrollToCell, showToast, ui } from "../ui/state.svelte";
import { EditHistory } from "./editHistory.svelte";
import { changedCellId, type SheetSnapshot } from "./history";
import { newCell, newSheet } from "./model";
import { cloneSpec, defaultSpec, paramValues, parsePlotCommand, specToCommand, substituteSpec } from "./plotSpec";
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
    // The editor echoes programmatic changes (undo, load); only a real edit counts as typing.
    if (cell.source === source) return;
    this.history.beginEdit(cell.id, "editar celda");
    cell.source = source;
    this.touch();
  }

  /** `plot`: spec of a new plot cell (default: an empty 2D one); its source is derived from it. */
  insertCell(index: number, type: CellType, source = "", label = "añadir celda", plot?: PlotSpec): string {
    this.history.record(label);
    const c = type === "plot" ? newCell("plot", "", plot ?? defaultSpec()) : newCell(type, source);
    if (c.plot) c.source = specToCommand(c.plot, this.sheet.settings);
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

  /**
   * Edits the form of a plot cell (`spec` is the new content; its command becomes the source).
   * `text`: typing in field `text.key` (consecutive edits of one field are one undo step);
   * `step`: a structural change (add/remove a function, switch 2D/3D…) taken as its own step.
   */
  editPlot(cell: Cell, spec: PlotSpec, how: { text: string } | { step: string }): void {
    if (cell.type !== "plot") return;
    if ("step" in how) this.history.record(how.step);
    else this.history.beginEdit(`${cell.id}:${how.text}`, "editar gráfico");
    cell.plot = cloneSpec(spec);
    cell.source = specToCommand(spec, this.sheet.settings);
    this.touch();
  }

  /** Whether cell `c` can become a cell of type `to` ("Convertir en …" in the cell menu). */
  canConvert(c: Cell, to: CellType): boolean {
    if (!isKnownCellType(c.type) || c.type === to) return false;
    if (c.type === "plot") return to === "math" && !!c.plot;
    if (to === "plot") return c.type === "math" && parsePlotCommand(c.source) !== null;
    return true;
  }

  /**
   * Converts a cell: text ⇄ cálculo keep the text; a plot cell becomes the equivalent plot(...)
   * command, with its adjustable constants replaced by their current values (so it runs on its own
   * and draws the same, without defining those names for the cells below); a math cell with a
   * single plot/plot3d command becomes a plot cell.
   */
  convertCell(c: Cell, to: CellType): void {
    if (!this.canConvert(c, to)) return;
    const spec = to === "plot" ? parsePlotCommand(c.source) : null;
    this.history.record(to === "plot" ? "convertir en gráfico" : "cambiar tipo de celda");
    let rerun = false;
    if (c.type === "plot") {
      const values = this.#paramValuesOf(c);
      rerun = Object.keys(values).length > 0 && this.runs.ran[c.id] === c.source;
      c.source = specToCommand(substituteSpec(c.plot!, values), this.sheet.settings);
    }
    c.type = to;
    delete c.isolated;
    delete c.plot;
    if (spec) {
      c.plot = spec;
      c.source = specToCommand(spec, this.sheet.settings);
    }
    // A cell that stays runnable keeps its output (same command); it goes stale if the text changed.
    if (!isRunnableCell(c)) this.runs.forget(c.id);
    // Constants replaced by their values: same picture, new text; redraw so the legend shows it.
    // A new plot cell draws at once (its free symbols become constants with sliders).
    if (rerun || spec) this.runs.runCell(c.id);
    this.touch();
    requestFocus(c.id);
  }

  /** Current values of the adjustable constants of plot cell `c` (the ones its last run found). */
  #paramValuesOf(c: Cell): Record<string, number> {
    const item = this.runs.outputs[c.id]?.items.find((it) => it.kind === "plot" || it.kind === "plot3d");
    const names = item && (item.kind === "plot" || item.kind === "plot3d") ? (item.params ?? []) : [];
    return c.plot ? paramValues(c.plot, names) : {};
  }

  /** Text ⇄ cálculo (kept for callers that only know these two). */
  toggleType(c: Cell): void {
    if (c.type === "math" || c.type === "markdown") this.convertCell(c, c.type === "math" ? "markdown" : "math");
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
    this.history.record("duplicar celda");
    const copy: Cell = { ...newCell("math"), type: c.type, source: c.source };
    if (c.isolated) copy.isolated = true;
    if (c.plot) copy.plot = cloneSpec(c.plot);
    if (c.extra) copy.extra = structuredClone($state.snapshot(c.extra));
    this.sheet.cells.splice(i + 1, 0, copy);
    this.touch();
    requestFocus(copy.id);
  }

  /** Ctrl/Shift/Alt+Enter in cell `i`: run it, then stay, go to the next cell or insert one below. */
  run(i: number, mode: RunMode): void {
    const c = this.sheet.cells[i];
    if (isRunnableCell(c)) this.runs.runCell(c.id);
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
    this.sheet.cells = to.cells.map((c) => {
      const copy = { ...c };
      if (c.plot) copy.plot = cloneSpec(c.plot);
      return copy;
    });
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
