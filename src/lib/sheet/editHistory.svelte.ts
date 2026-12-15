// Undo/redo of the open sheet: SheetHistory plus the grouping of text edits.
// Text edits are committed as one step after a pause, when another target is edited or when focus
// leaves the cell, so per-character undo stays inside the editor. See docs/ARCHITECTURE.md.
import type { Cell } from "../types";
import { sameSnapshot, SheetHistory, snapshotOf, type SheetSnapshot, type Step } from "./history";

/** Pause after which a run of text edits becomes one undo step. */
export const EDIT_PAUSE_MS = 1200;

interface Tracked {
  title: string;
  cells: Cell[];
}

export class EditHistory {
  #history = new SheetHistory();
  /** Text edit in progress: its target ("title" or a cell id) and the state before it. */
  #pending: { key: string; label: string; before: SheetSnapshot } | null = null;
  /** Title as of the last committed state (the title input updates the sheet before `beginEdit`). */
  #shadowTitle: string;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /**
   * A structural step was just recorded, undone or redone and nothing has been typed since: the
   * next Ctrl+Z / Ctrl+Y acts on the sheet even from a cell editor that has its own history (see
   * resolveShortcut). Cleared by the next text edit or by `settle()`.
   */
  #structural = false;
  /** Bumped on every change, so the getters below are reactive (the history is a plain object). */
  #version = $state(0);

  constructor(
    private readonly sheet: () => Tracked,
    private readonly pauseMs = EDIT_PAUSE_MS,
  ) {
    this.#shadowTitle = sheet().title;
  }

  get canUndo(): boolean {
    void this.#version;
    return this.#history.canUndo || this.#pending !== null;
  }
  get canRedo(): boolean {
    void this.#version;
    return this.#history.canRedo;
  }
  get undoLabel(): string | null {
    void this.#version;
    return this.#pending?.label ?? this.#history.undoLabel;
  }
  get redoLabel(): string | null {
    void this.#version;
    return this.#history.redoLabel;
  }
  get structuralPending(): boolean {
    void this.#version;
    return this.#structural;
  }
  /** Id of the step undo would revert (see SheetHistory.topId). */
  get topId(): number | null {
    return this.#history.topId;
  }

  #current(): SheetSnapshot {
    const s = this.sheet();
    return snapshotOf(s.title, s.cells);
  }

  /** Commits the text edit in progress (if it changed anything) as one step. */
  flush(): void {
    clearTimeout(this.#timer);
    const p = this.#pending;
    this.#pending = null;
    if (p && !sameSnapshot(p.before, this.#current())) this.#history.push(p.label, p.before);
    this.#shadowTitle = this.sheet().title;
    this.#version++;
  }

  /** The user took over (clicked into an editor): the editor's own undo applies again. */
  settle(): void {
    if (!this.#structural) return;
    this.#structural = false;
    this.#version++;
  }

  /** Call BEFORE applying a text edit (cell `key` or "title"). Consecutive edits of one target are one step. */
  beginEdit(key: string, label: string): void {
    this.#structural = false;
    if (this.#pending && this.#pending.key !== key) this.flush();
    if (!this.#pending) {
      this.#history.dropRedo();
      this.#pending = { key, label, before: snapshotOf(this.#shadowTitle, this.sheet().cells) };
    }
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.flush(), this.pauseMs);
    this.#version++;
  }

  /** Call BEFORE a structural change. Returns the step id (to tie a toast action to it). */
  record(label: string): number {
    this.flush();
    const id = this.#history.push(label, this.#current());
    this.#structural = true;
    this.#version++;
    return id;
  }

  /** Steps back. Returns the state to restore and the one being left, or null if there is nothing to undo. */
  undo(): (Step & { from: SheetSnapshot }) | null {
    return this.#move((from) => this.#history.undo(from));
  }

  redo(): (Step & { from: SheetSnapshot }) | null {
    return this.#move((from) => this.#history.redo(from));
  }

  #move(go: (from: SheetSnapshot) => Step | null): (Step & { from: SheetSnapshot }) | null {
    this.flush();
    const from = this.#current();
    const step = go(from);
    if (!step) return null;
    this.#shadowTitle = step.state.title;
    this.#structural = true;
    this.#version++;
    return { ...step, from };
  }

  /** Forgets everything (another sheet was loaded). */
  reset(title: string): void {
    clearTimeout(this.#timer);
    this.#pending = null;
    this.#structural = false;
    this.#history.clear();
    this.#shadowTitle = title;
    this.#version++;
  }

  dispose(): void {
    clearTimeout(this.#timer);
  }
}
