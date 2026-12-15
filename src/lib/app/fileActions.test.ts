import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeSheet, newCell } from "../sheet/model";
import type { Sheet } from "../types";

const files = vi.hoisted(() => ({
  openSheetDialog: vi.fn(),
  openSheetPath: vi.fn(),
  saveSheet: vi.fn(),
  saveSheetAsDialog: vi.fn(),
  exportMarkdownDialog: vi.fn(),
}));
const api = vi.hoisted(() => ({ pathsExist: vi.fn(), recoveryDelete: vi.fn(), restartApp: vi.fn() }));
const lib = vi.hoisted(() => ({ followSavedAs: vi.fn(), forgetRecent: vi.fn(), rememberRecent: vi.fn() }));
const win = vi.hoisted(() => ({ destroy: vi.fn() }));
vi.mock("../sheet/files", () => files);
vi.mock("../api", async (orig) => ({ ...(await orig<object>()), ...api }));
vi.mock("../appConfig.svelte", async (orig) => ({ ...(await orig<object>()), ...lib }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => win }));

import { createLocalEngine } from "../engine/local";
import { SheetSession } from "../sheet/session.svelte";
import { toasts, ui } from "../ui/state.svelte";
import { FileActions } from "./fileActions.svelte";
import type { RecoverySnapshots } from "./recovery";

const sheetNamed = (title: string): Sheet => makeSheet(title, [newCell("math", "1")]);

function setup(path: string | null = "/docs/a.jaiden", dirty = false) {
  const session = new SheetSession(createLocalEngine());
  session.load(sheetNamed("A"), path, dirty);
  const snaps = { pause: vi.fn(), resume: vi.fn(), drop: vi.fn(async () => {}), save: vi.fn() };
  const onload = vi.fn();
  const fa = new FileActions(session, snaps as unknown as RecoverySnapshots, onload);
  return { session, fa, snaps, onload };
}

/** Waits for the save dialog and answers it. */
async function answer(fa: FileActions, choice: "save" | "discard" | "cancel") {
  await vi.waitFor(() => expect(fa.confirm).not.toBeNull());
  fa.confirm!.resolve(choice);
}

beforeEach(() => {
  vi.clearAllMocks();
  toasts.splice(0);
  files.saveSheet.mockResolvedValue(undefined);
  api.recoveryDelete.mockResolvedValue(undefined);
  win.destroy.mockResolvedValue(undefined);
});

describe("unsaved-changes guard", () => {
  it("a clean sheet proceeds without asking", async () => {
    const { fa } = setup();
    expect(await fa.resolveUnsaved()).toBe(true);
    expect(fa.confirm).toBeNull();
  });

  it("Cancelar stops, No guardar proceeds, Guardar saves first", async () => {
    const { fa, session } = setup("/docs/a.jaiden", true);
    let r = fa.resolveUnsaved();
    expect(fa.blocked).toBe(true);
    await answer(fa, "cancel");
    expect(await r).toBe(false);
    expect(fa.confirm).toBeNull();
    expect(fa.blocked).toBe(false);

    r = fa.resolveUnsaved();
    expect(fa.confirm!.message).toBe('"A" tiene cambios sin guardar.');
    await answer(fa, "discard");
    expect(await r).toBe(true);
    expect(files.saveSheet).not.toHaveBeenCalled();

    r = fa.resolveUnsaved();
    await answer(fa, "save");
    expect(await r).toBe(true);
    expect(files.saveSheet).toHaveBeenCalledWith(expect.objectContaining({ title: "A" }), "/docs/a.jaiden", true);
    expect(session.dirty).toBe(false);
  });

  it("a failed save keeps the sheet and says why", async () => {
    const { fa, session } = setup("/docs/a.jaiden", true);
    files.saveSheet.mockRejectedValueOnce(new Error("sin permiso"));
    const r = fa.resolveUnsaved();
    await answer(fa, "save");
    expect(await r).toBe(false);
    expect(session.dirty).toBe(true);
    expect(toasts.at(-1)).toMatchObject({ kind: "error", text: "sin permiso" });
  });

  it("only one flow at a time", async () => {
    const { fa } = setup(null, true);
    const first = fa.resolveUnsaved();
    expect(await fa.resolveUnsaved()).toBe(false);
    await answer(fa, "discard");
    expect(await first).toBe(true);
  });

  it("Nueva asks first and loads a blank sheet", async () => {
    const { fa, session, onload } = setup("/docs/a.jaiden", true);
    const p = fa.newSheet();
    await answer(fa, "discard");
    await p;
    expect(session.path).toBeNull();
    expect(session.dirty).toBe(false);
    expect(session.sheet.title).toBe("Sin título");
    expect(session.sheet.cells).toHaveLength(1);
    expect(onload).toHaveBeenCalledOnce();
  });
});

describe("save as", () => {
  it("adopts the new path and moves pinned/group references", async () => {
    const { fa, session } = setup("/docs/a.jaiden", true);
    files.saveSheetAsDialog.mockResolvedValueOnce("/docs/b.jaiden");
    expect(await fa.saveAs()).toBe(true);
    expect(session.path).toBe("/docs/b.jaiden");
    expect(session.dirty).toBe(false);
    expect(lib.followSavedAs).toHaveBeenCalledWith("/docs/a.jaiden", "/docs/b.jaiden");
    expect(lib.rememberRecent).toHaveBeenCalledWith("/docs/b.jaiden");
    expect(toasts.at(-1)!.text).toBe("Hoja guardada.");
  });

  it("does not move references for a first save or the same path", async () => {
    const { fa } = setup(null, true);
    files.saveSheetAsDialog.mockResolvedValueOnce("/docs/new.jaiden");
    await fa.saveAs();
    files.saveSheetAsDialog.mockResolvedValueOnce("/docs/new.jaiden");
    await fa.saveAs();
    expect(lib.followSavedAs).not.toHaveBeenCalled();
  });

  it("cancelled: nothing changes", async () => {
    const { fa, session } = setup("/docs/a.jaiden", true);
    files.saveSheetAsDialog.mockResolvedValueOnce(null);
    expect(await fa.saveAs()).toBe(false);
    expect(session.path).toBe("/docs/a.jaiden");
    expect(session.dirty).toBe(true);
  });

  it("Guardar without a path goes through Guardar como", async () => {
    const { fa } = setup(null, true);
    files.saveSheetAsDialog.mockResolvedValueOnce(null);
    expect(await fa.save()).toBe(false);
    expect(files.saveSheetAsDialog).toHaveBeenCalledOnce();
    expect(files.saveSheet).not.toHaveBeenCalled();
  });
});

describe("open", () => {
  it("opens a .jaiden with its path and a Markdown import without one", async () => {
    const { fa, session } = setup();
    files.openSheetDialog.mockResolvedValueOnce({ sheet: sheetNamed("B"), path: "/docs/b.jaiden", kind: "jaiden" });
    await fa.open();
    expect(session.sheet.title).toBe("B");
    expect(session.path).toBe("/docs/b.jaiden");
    expect(lib.rememberRecent).toHaveBeenLastCalledWith("/docs/b.jaiden");
    files.openSheetPath.mockResolvedValueOnce({ sheet: sheetNamed("C"), path: "/docs/c.md", kind: "markdown" });
    await fa.openPath("/docs/c.md");
    expect(session.sheet.title).toBe("C");
    expect(session.path).toBeNull();
    expect(lib.rememberRecent).toHaveBeenLastCalledWith("/docs/c.md");
  });

  it("a recent known to be missing is removed from the list without asking", async () => {
    const { fa } = setup("/docs/a.jaiden", true);
    await fa.openPath("/old/x.jaiden", true);
    expect(fa.confirm).toBeNull();
    expect(lib.forgetRecent).toHaveBeenCalledWith("/old/x.jaiden");
    expect(toasts.at(-1)!.text).toBe("No se encontró «x.jaiden»; se quitó de la lista.");
  });

  it("a failed open forgets the recent only if the file is gone", async () => {
    const { fa, session } = setup();
    files.openSheetPath.mockRejectedValue(new Error("archivo dañado"));
    api.pathsExist.mockResolvedValueOnce([true]);
    await fa.openPath("/docs/x.jaiden");
    expect(lib.forgetRecent).not.toHaveBeenCalled();
    expect(toasts.at(-1)!.text).toBe("archivo dañado");
    api.pathsExist.mockResolvedValueOnce([false]);
    await fa.openPath("/docs/x.jaiden");
    expect(lib.forgetRecent).toHaveBeenCalledWith("/docs/x.jaiden");
    expect(session.sheet.title).toBe("A");
    expect(ui.busy).toBeNull();
  });
});

describe("recovery", () => {
  it("recovering loads the snapshot as unsaved and deletes it", async () => {
    const { fa, session } = setup();
    const entry = { sessionId: "s1", path: "/docs/r.jaiden", title: "R", savedAt: 0, sheet: JSON.stringify({ format: "jaiden", version: 2, title: "R", cells: [] }) };
    fa.recovery = [entry, { ...entry, sessionId: "s2" }];
    const rev = session.rev;
    await fa.recover(entry);
    expect(session.sheet.title).toBe("R");
    expect(session.path).toBe("/docs/r.jaiden");
    expect(session.dirty).toBe(true);
    expect(session.rev).toBeGreaterThan(rev);
    expect(api.recoveryDelete).toHaveBeenCalledWith("s1");
    expect(fa.recovery.map((e) => e.sessionId)).toEqual(["s2"]);
  });

  it("an unreadable snapshot is reported", async () => {
    const { fa, session } = setup();
    await fa.recover({ sessionId: "s1", path: null, title: "R", savedAt: 0, sheet: "{roto" });
    expect(session.sheet.title).toBe("A");
    expect(toasts.at(-1)!.text).toMatch(/^No se pudo recuperar la hoja: /);
  });

  it("discarding deletes every listed snapshot, even if one fails", async () => {
    const { fa } = setup();
    const e = (id: string) => ({ sessionId: id, path: null, title: id, savedAt: 0, sheet: "" });
    fa.recovery = [e("1"), e("2"), e("3")];
    api.recoveryDelete.mockRejectedValueOnce(new Error("x"));
    await fa.discardRecovery([e("1"), e("2")]);
    expect(api.recoveryDelete).toHaveBeenCalledTimes(2);
    expect(fa.recovery.map((x) => x.sessionId)).toEqual(["3"]);
  });
});

describe("window close and restart", () => {
  const closeEvent = () => ({ preventDefault: vi.fn() }) as unknown as Parameters<FileActions["onCloseRequested"]>[0];

  it("a clean sheet lets the window close", () => {
    const { fa } = setup();
    const e = closeEvent();
    fa.onCloseRequested(e);
    expect(e.preventDefault).not.toHaveBeenCalled();
  });

  it("unsaved changes: ask, then drop the snapshot and close", async () => {
    const { fa, snaps } = setup("/docs/a.jaiden", true);
    const e = closeEvent();
    fa.onCloseRequested(e);
    expect(e.preventDefault).toHaveBeenCalled();
    const again = closeEvent();
    fa.onCloseRequested(again); // already asking
    expect(again.preventDefault).toHaveBeenCalled();
    await answer(fa, "discard");
    await vi.waitFor(() => expect(win.destroy).toHaveBeenCalledOnce());
    expect(snaps.pause).toHaveBeenCalled();
    expect(snaps.drop).toHaveBeenCalled();
  });

  it("Cancelar keeps the window open", async () => {
    const { fa, snaps } = setup("/docs/a.jaiden", true);
    fa.onCloseRequested(closeEvent());
    await answer(fa, "cancel");
    await new Promise((r) => setTimeout(r, 0));
    expect(win.destroy).not.toHaveBeenCalled();
    expect(snaps.pause).not.toHaveBeenCalled();
  });

  it("restart goes through the same guard; a failure re-enables snapshots", async () => {
    const { fa, snaps } = setup();
    api.restartApp.mockRejectedValueOnce(new Error("no"));
    await fa.restart();
    expect(snaps.pause).toHaveBeenCalled();
    expect(snaps.resume).toHaveBeenCalled();
    expect(toasts.at(-1)!.text).toBe("no");
    api.restartApp.mockResolvedValueOnce(undefined);
    await fa.restart();
    const e = closeEvent();
    fa.onCloseRequested(e); // restarting: the window may close
    expect(e.preventDefault).not.toHaveBeenCalled();
  });
});
