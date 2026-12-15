import { describe, expect, it } from "vitest";
import { resolveShortcut, type KeyLike, type ShortcutContext } from "./shortcuts";

const idle: ShortcutContext = { home: false, blocked: false, modal: false, recovery: false, textTarget: false };
const key = (k: string, mods: Partial<KeyLike> = {}): KeyLike => ({ key: k, ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, ...mods });
const run = (k: KeyLike, ctx: Partial<ShortcutContext> = {}) => resolveShortcut(k, { ...idle, ...ctx });

describe("resolveShortcut", () => {
  it("maps the sheet shortcuts", () => {
    expect(run(key("n"))).toEqual({ action: "new" });
    expect(run(key("o"))).toEqual({ action: "open" });
    expect(run(key("s"))).toEqual({ action: "save" });
    expect(run(key("S", { shiftKey: true }))).toEqual({ action: "saveAs" });
    expect(run(key("p"))).toEqual({ action: "exportPdf" });
    expect(run(key("Enter", { shiftKey: true }))).toEqual({ action: "runAll" });
    expect(run(key("H", { shiftKey: true }))).toEqual({ action: "home" });
    expect(run(key("A", { shiftKey: true }))).toEqual({ action: "ai" });
    expect(run(key("z"))).toEqual({ action: "undo" });
    expect(run(key("Z", { shiftKey: true }))).toEqual({ action: "redo" });
    expect(run(key("y"))).toEqual({ action: "redo" });
  });

  it("⌘ works like Ctrl; Alt, no modifier or unknown keys are not shortcuts", () => {
    expect(run(key("s", { ctrlKey: false, metaKey: true }))).toEqual({ action: "save" });
    expect(run(key("s", { ctrlKey: false }))).toBeNull();
    expect(run(key("s", { altKey: true }))).toBeNull();
    expect(run(key("k"))).toBeNull();
    expect(run(key("Enter"))).toBeNull();
    expect(run(key("N", { shiftKey: true }))).toBeNull();
    expect(run(key("P", { shiftKey: true }))).toBeNull();
    expect(run(key("Y", { shiftKey: true }))).toBeNull();
    expect(run(key("h"))).toBeNull();
  });

  it("on the home screen only New, Open and Inicio apply", () => {
    const home = { home: true };
    expect(run(key("n"), home)).toEqual({ action: "new" });
    expect(run(key("o"), home)).toEqual({ action: "open" });
    expect(run(key("H", { shiftKey: true }), home)).toEqual({ action: "home" });
    for (const k of [key("s"), key("p"), key("z"), key("A", { shiftKey: true }), key("Enter", { shiftKey: true })]) {
      expect(run(k, home)).toBeNull();
    }
  });

  it("while an unsaved-changes flow runs, shortcuts are swallowed", () => {
    const blocked = { blocked: true };
    for (const k of [key("n"), key("o"), key("s"), key("p"), key("H", { shiftKey: true }), key("A", { shiftKey: true })]) {
      expect(run(k, blocked)).toEqual({ action: null });
    }
    expect(run(key("z"), blocked)).toBeNull(); // undo is let through untouched
  });

  it("modals block Inicio, the assistant and undo, but not the file shortcuts", () => {
    const modal = { modal: true };
    expect(run(key("H", { shiftKey: true }), modal)).toEqual({ action: null });
    expect(run(key("A", { shiftKey: true }), modal)).toEqual({ action: null });
    expect(run(key("z"), modal)).toBeNull();
    expect(run(key("s"), modal)).toEqual({ action: "save" });
  });

  it("the recovery dialog blocks Inicio and undo only", () => {
    const rec = { recovery: true };
    expect(run(key("H", { shiftKey: true }), rec)).toEqual({ action: null });
    expect(run(key("z"), rec)).toBeNull();
    expect(run(key("A", { shiftKey: true }), rec)).toEqual({ action: "ai" });
    expect(run(key("n"), rec)).toEqual({ action: "new" });
  });

  it("inside a text field the native undo wins", () => {
    expect(run(key("z"), { textTarget: true })).toBeNull();
    expect(run(key("y"), { textTarget: true })).toBeNull();
    expect(run(key("s"), { textTarget: true })).toEqual({ action: "save" });
  });
});

describe("undo inside a cell editor", () => {
  const inEditor = (undo: number, redo: number) => ({ textTarget: true, editorHistory: { undo, redo } });
  it("the editor's own history wins while it has steps", () => {
    expect(run(key("z"), inEditor(3, 0))).toBeNull();
    expect(run(key("Z", { shiftKey: true }), inEditor(0, 2))).toBeNull();
    expect(run(key("y"), inEditor(0, 2))).toBeNull();
  });
  it("falls through to the sheet once the editor has nothing to undo / redo", () => {
    expect(run(key("z"), inEditor(0, 0))).toEqual({ action: "undo" });
    expect(run(key("z"), inEditor(0, 5))).toEqual({ action: "undo" });
    expect(run(key("Z", { shiftKey: true }), inEditor(4, 0))).toEqual({ action: "redo" });
    expect(run(key("y"), inEditor(4, 0))).toEqual({ action: "redo" });
  });
  it("a pending structural step wins over the editor's history, in both directions", () => {
    const pending = (undo: number, redo: number) => ({ ...inEditor(undo, redo), structuralPending: true });
    expect(run(key("z"), pending(3, 0))).toEqual({ action: "undo" });
    expect(run(key("Z", { shiftKey: true }), pending(0, 2))).toEqual({ action: "redo" });
    expect(run(key("y"), pending(0, 2))).toEqual({ action: "redo" });
    expect(run(key("z"), { ...inEditor(3, 0), structuralPending: false })).toBeNull();
  });
  it("a pending structural step does not override plain inputs or blocked states", () => {
    expect(run(key("z"), { textTarget: true, structuralPending: true })).toBeNull();
    expect(run(key("z"), { ...inEditor(3, 0), structuralPending: true, modal: true })).toBeNull();
  });
  it("plain inputs keep their native undo; blocked states never fall through", () => {
    expect(run(key("z"), { textTarget: true })).toBeNull();
    expect(run(key("z"), { ...inEditor(0, 0), modal: true })).toBeNull();
    expect(run(key("z"), { ...inEditor(0, 0), blocked: true })).toBeNull();
  });
});
