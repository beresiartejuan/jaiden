// File flows of the open sheet: Nueva, Abrir (dialog / recent / launch path), Guardar, Guardar como,
// Exportar Markdown, the welcome sheet, crash recovery, window close and app restart. All of them
// go through one Guardar / No guardar / Cancelar guard. See docs/ARCHITECTURE.md.
import { getCurrentWindow, type CloseRequestedEvent } from "@tauri-apps/api/window";
import { pathsExist, recoveryDelete, restartApp, type RecoveryEntry } from "../api";
import { appConfig, followSavedAs, forgetRecent, rememberRecent } from "../appConfig.svelte";
import { exportMarkdownDialog, openSheetDialog, openSheetPath, saveSheet, saveSheetAsDialog } from "../sheet/files";
import { newSheet, parseSheet } from "../sheet/model";
import { fileName } from "../paths";
import type { SheetSession } from "../sheet/session.svelte";
import { welcomeSheet } from "../sheet/welcome";
import type { CellOutput, Sheet } from "../types";
import { anyPlotToPngBytes, plotKey } from "../ui/plotExport";
import { decoratePlotOutput } from "../sheet/plotSpec";
import { errMsg, showToast, startBusy } from "../ui/state.svelte";
import type { RecoverySnapshots } from "./recovery";

export type SaveChoice = "save" | "discard" | "cancel";

export interface ConfirmRequest {
  title: string;
  message: string;
  resolve: (choice: SaveChoice) => void;
}

export class FileActions {
  /** The Guardar / No guardar / Cancelar dialog on screen. */
  confirm = $state<ConfirmRequest | null>(null);
  /** Snapshots of crashed sessions offered by the recovery dialog. */
  recovery = $state<RecoveryEntry[]>([]);
  /** An unsaved-changes flow (ask + save) is in progress: no second one may start. */
  #busy = false;
  /** App restart in progress: let the window close. */
  #restarting = false;

  constructor(
    private readonly session: SheetSession,
    private readonly snapshots: RecoverySnapshots,
    /** Runs whenever another sheet is loaded (App leaves the home screen). */
    private readonly onload: () => void = () => {},
  ) {}

  /** An unsaved-changes flow or its dialog is in progress. */
  get blocked(): boolean {
    return this.#busy || this.confirm !== null;
  }

  #load(s: Sheet, path: string | null, dirty: boolean): void {
    this.session.load(s, path, dirty);
    this.onload();
  }

  // ---------- Unsaved changes ----------

  /** Shows the Guardar / No guardar / Cancelar dialog. Escape and the close X resolve "cancel". */
  #askSaveChanges(): Promise<SaveChoice> {
    return new Promise((resolve) => {
      this.confirm = {
        title: "¿Guardar los cambios?",
        message: `"${this.session.sheet.title || "Sin título"}" tiene cambios sin guardar.`,
        resolve: (choice) => {
          this.confirm = null;
          resolve(choice);
        },
      };
    });
  }

  /**
   * Shared guard for Nuevo, Abrir, window close and restart.
   * true = the caller may proceed (not dirty, "No guardar", or "Guardar" and the save succeeded).
   * false = cancelled, save failed/cancelled, or another unsaved-changes flow is already running.
   */
  async resolveUnsaved(): Promise<boolean> {
    if (this.blocked) return false;
    if (!this.session.dirty) return true;
    this.#busy = true;
    try {
      const choice = await this.#askSaveChanges();
      if (choice === "cancel") return false;
      if (choice === "discard") return true;
      return await this.save();
    } finally {
      this.#busy = false;
    }
  }

  // ---------- New / welcome / open ----------

  async newSheet(): Promise<void> {
    if (!(await this.resolveUnsaved())) return;
    this.#load(newSheet("Sin título", appConfig.sheetDefaults), null, false);
  }

  /** Loads the welcome sheet without asking (first launch). */
  showWelcome(): void {
    this.#load(welcomeSheet(appConfig.sheetDefaults), null, false);
    this.session.isWelcome = true;
  }

  async welcome(): Promise<void> {
    if (!(await this.resolveUnsaved())) return;
    this.showWelcome();
  }

  /** Opens a known path (recents, home screen, launch argument). `missing`: already known not to exist. */
  async openPath(p: string, missing = false): Promise<void> {
    const gone = () => {
      forgetRecent(p);
      showToast(`No se encontró «${fileName(p)}»; se quitó de la lista.`, "error");
    };
    if (missing) return gone();
    if (!(await this.resolveUnsaved())) return;
    const done = startBusy(`Abriendo «${fileName(p)}»…`);
    try {
      const r = await openSheetPath(p);
      this.#load(r.sheet, r.kind === "jaiden" ? r.path : null, false);
      rememberRecent(r.path);
    } catch (e) {
      let exists = true;
      try {
        exists = (await pathsExist([p]))[0] !== false;
      } catch {
        /* fuera de Tauri */
      }
      if (exists) showToast(errMsg(e), "error");
      else gone();
    } finally {
      done();
    }
  }

  async open(): Promise<void> {
    if (!(await this.resolveUnsaved())) return;
    let done = () => {};
    try {
      const r = await openSheetDialog(() => (done = startBusy("Abriendo la hoja…")));
      if (!r) return;
      this.#load(r.sheet, r.kind === "jaiden" ? r.path : null, false);
      rememberRecent(r.path);
    } catch (e) {
      showToast(errMsg(e), "error");
    } finally {
      done();
    }
  }

  // ---------- Save / export ----------

  /** Returns true only if the sheet was actually written (not cancelled, no error). */
  async saveAs(): Promise<boolean> {
    const s = this.session;
    let done = () => {};
    try {
      const old = s.path;
      const p = await saveSheetAsDialog(s.snapshot(), s.sheet.title, appConfig.compressSheets, () => (done = startBusy("Guardando…")));
      if (!p) return false;
      s.path = p;
      // Pinned and grouped references follow the sheet to its new path.
      if (old && old !== p) await followSavedAs(old, p);
      rememberRecent(p);
      s.dirty = false;
      showToast("Hoja guardada.", "success", 2200);
      return true;
    } catch (e) {
      showToast(errMsg(e), "error");
      return false;
    } finally {
      done();
    }
  }

  /** Returns true only if the sheet was actually written (not cancelled, no error). */
  async save(): Promise<boolean> {
    const s = this.session;
    if (!s.path) return this.saveAs();
    const done = startBusy("Guardando…");
    try {
      await saveSheet(s.snapshot(), s.path, appConfig.compressSheets);
      s.dirty = false;
      showToast("Hoja guardada.", "success", 2200);
      return true;
    } catch (e) {
      showToast(errMsg(e), "error");
      return false;
    } finally {
      done();
    }
  }

  async exportMarkdown(): Promise<void> {
    let done = () => {};
    try {
      const outs = $state.snapshot(this.session.runs.outputs) as Record<string, CellOutput>;
      const sheet = this.session.snapshot();
      // Plot cells: the colours, labels and y range of their form.
      for (const c of sheet.cells) if (c.plot && outs[c.id]) outs[c.id] = decoratePlotOutput(outs[c.id], c.plot);
      const p = await exportMarkdownDialog(sheet, outs, {
        plotPng: (cellId, i) => {
          const item = outs[cellId]?.items[i];
          if (!item || (item.kind !== "plot" && item.kind !== "plot3d")) return Promise.reject(new Error("Gráfico no disponible."));
          return anyPlotToPngBytes(item, { width: 1600, height: 900, theme: "light", key: plotKey(cellId, i) });
        },
        onpicked: () => (done = startBusy("Exportando Markdown…")),
      });
      if (p) showToast("Markdown exportado.", "success", 2500);
    } catch (e) {
      showToast(errMsg(e), "error");
    } finally {
      done();
    }
  }

  // ---------- Crash recovery ----------

  async recover(e: RecoveryEntry): Promise<void> {
    if (!(await this.resolveUnsaved())) return;
    try {
      const s = parseSheet(e.sheet);
      this.#load(s, e.path, true);
      this.session.rev++;
      await recoveryDelete(e.sessionId);
      this.recovery = this.recovery.filter((x) => x.sessionId !== e.sessionId);
      showToast("Hoja recuperada. Guárdala para conservar los cambios.", "success", 6000);
    } catch (err) {
      showToast(`No se pudo recuperar la hoja: ${errMsg(err)}`, "error");
    }
  }

  async discardRecovery(list: RecoveryEntry[]): Promise<void> {
    for (const e of list) await recoveryDelete(e.sessionId).catch(() => {});
    this.recovery = this.recovery.filter((x) => !list.some((d) => d.sessionId === x.sessionId));
  }

  // ---------- Window close (X, Alt+F4, OS) and restart ----------

  async #closeFlow(): Promise<void> {
    if (!(await this.resolveUnsaved())) return; // cancelled or save failed: stay open
    this.snapshots.pause();
    await this.snapshots.drop(); // normal close (also after "No guardar"): nothing to recover
    try {
      // destroy() does not re-emit close-requested, so this cannot loop.
      await getCurrentWindow().destroy();
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }

  onCloseRequested(event: CloseRequestedEvent): void {
    if (this.#restarting) return;
    if (this.blocked) {
      event.preventDefault(); // already asking the user
      return;
    }
    if (!this.session.dirty) return; // nothing unsaved: let the window close
    event.preventDefault();
    this.#closeFlow();
  }

  /** Restart (apply a new memory limit) through the same Guardar / No guardar / Cancelar flow. */
  async restart(): Promise<void> {
    if (this.blocked) return;
    try {
      if (!(await this.resolveUnsaved())) return;
      this.#restarting = true; // app.restart() does not go through the close flow, but be safe
      this.snapshots.pause();
      await this.snapshots.drop();
      await restartApp();
    } catch (e) {
      this.#restarting = false;
      this.snapshots.resume();
      showToast(errMsg(e), "error");
    }
  }
}
