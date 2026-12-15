// App-wide keyboard shortcuts (Ctrl/⌘ + key). Shortcuts inside a cell editor live in ui/editor.ts.
// Pure: decides what a key press does given what is on screen; App.svelte runs the action.

export type ShortcutAction = "home" | "ai" | "undo" | "redo" | "new" | "open" | "save" | "saveAs" | "exportPdf" | "runAll";

export interface ShortcutContext {
  /** The home screen (Inicio) is shown instead of the sheet. */
  home: boolean;
  /** An unsaved-changes flow (dialog or save) is in progress. */
  blocked: boolean;
  /** Settings or the cheatsheet is open. */
  modal: boolean;
  /** The recovery dialog is open. */
  recovery: boolean;
  /** The key went to a text field or a cell editor (their own undo wins). */
  textTarget: boolean;
  /**
   * When the key went to a cell editor: how many undo / redo steps its own history holds. Once
   * that history is exhausted (e.g. focus landed there after deleting a cell) Ctrl+Z falls
   * through to the sheet undo. Absent for plain inputs, whose native undo always wins.
   */
  editorHistory?: { undo: number; redo: number };
  /**
   * A sheet-level structural step (delete, insert, move…) was just made, undone or redone and the
   * user has not typed since: Ctrl+Z / Ctrl+Y act on the sheet even if the editor has history.
   */
  structuralPending?: boolean;
}

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/**
 * What a key press does: null = not a shortcut (let it through). Otherwise the default action
 * must be prevented, and `action` is what to run (null when the shortcut is blocked right now).
 */
export function resolveShortcut(e: KeyLike, ctx: ShortcutContext): { action: ShortcutAction | null } | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = e.key.toLowerCase();
  const shift = e.shiftKey;
  if (k === "h" && shift) return { action: !ctx.blocked && !ctx.modal && !ctx.recovery ? "home" : null };
  // On the home screen the sheet is hidden: only New and Open apply.
  if (ctx.home && !((k === "n" || k === "o") && !shift)) return null;
  if (k === "a" && shift) return { action: !ctx.blocked && !ctx.modal ? "ai" : null };
  if (k === "z" || (k === "y" && !shift)) {
    // Inside an input the native undo wins; inside a cell editor its own history wins while it
    // has steps in that direction (unless a structural step is pending); otherwise it acts on the sheet.
    if (ctx.blocked || ctx.modal || ctx.recovery) return null;
    const redo = k === "y" || shift;
    if (ctx.textTarget) {
      const h = ctx.editorHistory;
      if (!h || (!ctx.structuralPending && (redo ? h.redo : h.undo) > 0)) return null;
    }
    return { action: redo ? "redo" : "undo" };
  }
  let action: ShortcutAction | null = null;
  if (k === "n" && !shift) action = "new";
  else if (k === "o" && !shift) action = "open";
  else if (k === "s") action = shift ? "saveAs" : "save";
  else if (k === "p" && !shift) action = "exportPdf";
  else if (k === "enter" && shift) action = "runAll";
  if (!action) return null;
  // Never stack a second dialog or save flow.
  return { action: ctx.blocked ? null : action };
}

/** True if the event target is a text field or a cell editor. */
export function isTextTarget(t: EventTarget | null): boolean {
  return t instanceof Element && !!t.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), .cm-editor");
}
