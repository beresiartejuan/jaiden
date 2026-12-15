<script lang="ts">
  import { onMount, tick } from "svelte";
  import { getCurrentWindow, type CloseRequestedEvent } from "@tauri-apps/api/window";
  import { isKnownCellType, type Cell, type CellOutput, type CellType, type Sheet } from "./lib/types";
  import { createEngine, isCancelled } from "./lib/engine";
  import {
    newCell,
    newSheet,
    openSheetDialog,
    openSheetPath,
    parseSheet,
    saveSheet,
    saveSheetAsDialog,
    exportMarkdownDialog,
    pickPdfPath,
  } from "./lib/sheet";
  import {
    exportPdf,
    getLaunchPath,
    pathsExist,
    recoveryDelete,
    recoveryList,
    recoveryWrite,
    restartApp,
    takeConfigWarnings,
    type RecoveryEntry,
  } from "./lib/api";
  import {
    appConfig,
    clearRecent,
    followSavedAs,
    forgetRecent,
    loadAppConfig,
    resolveTheme,
    rememberRecent,
    updateAppConfig,
  } from "./lib/appConfig.svelte";
  import { serializeSheet as sheetToJson } from "./lib/sheet/model";
  import { changedCellId, sameSnapshot, SheetHistory, snapshotOf, type SheetSnapshot } from "./lib/sheet/history";
  import { welcomeSheet } from "./lib/sheet/welcome";
  import { fileName } from "./lib/sheet/recent";
  import { sheetBackgroundHex } from "./lib/ui/pdfBackground";
  import { listen } from "@tauri-apps/api/event";
  import { anyPlotToPngBytes, preparePlotsForPrint } from "./lib/ui/plotExport";
  import { ui, requestFocus, showToast, errMsg, onMemoryUsage, flashCell, startBusy } from "./lib/ui/state.svelte";
  import TopBar from "./lib/components/TopBar.svelte";
  import CellView from "./lib/components/Cell.svelte";
  import Inserter from "./lib/components/Inserter.svelte";
  import SettingsModal from "./lib/components/SettingsModal.svelte";
  import CheatsheetModal from "./lib/components/CheatsheetModal.svelte";
  import ConfirmDialog from "./lib/components/ConfirmDialog.svelte";
  import RecoveryDialog from "./lib/components/RecoveryDialog.svelte";
  import Home from "./lib/components/Home.svelte";
  import AiPanel from "./lib/components/AiPanel.svelte";
  import { serializeSheet } from "./lib/ai/context";
  import { refreshAiConfig } from "./lib/ai/config.svelte";
  import { setToolHost } from "./lib/ai/chat.svelte";
  import { aiWebFetch } from "./lib/ai/api";
  import { createScratchEvaluator } from "./lib/ai/evaluate";
  import type { SheetView, ToolHost } from "./lib/ai/tools";
  import type { CodeBlockKind } from "./lib/ai/prompt";
  import Toasts from "./lib/components/Toasts.svelte";
  import BusyIndicator from "./lib/components/BusyIndicator.svelte";

  const engine = createEngine();

  let sheet = $state<Sheet>(newSheet("Sin título"));
  let path = $state<string | null>(null);
  let dirty = $state(false);
  let outputs = $state<Record<string, CellOutput>>({});
  let ran = $state<Record<string, string>>({});
  let counters = $state<Record<string, number>>({});
  let running = $state<Record<string, boolean>>({});
  /** "Ejecutar todo" in progress (cells finished / total), for the top bar. */
  let runProgress = $state<{ done: number; total: number } | null>(null);
  /** Cell whose computation is in progress in the engine (not just queued), and whether it is slow. */
  let executingId: string | null = null;
  let slowId = $state<string | null>(null);
  let slowTimer: ReturnType<typeof setTimeout> | undefined;
  let execCount = 0;
  let gen = 0;
  let queue: Promise<void> = Promise.resolve();
  let showSettings = $state(false);
  let showCheatsheet = $state(false);
  let settingsSection = $state<"ai" | "ai-permissions" | undefined>(undefined);
  let aiOpen = $state(false);
  type SaveChoice = "save" | "discard" | "cancel";
  let confirm = $state<{ title: string; message: string; resolve: (choice: SaveChoice) => void } | null>(null);
  let restarting = false; // app restart in progress: let the window close
  let busy = false; // an unsaved-changes flow (ask + save) is in progress: no second one may start

  let recoveryEntries = $state<RecoveryEntry[]>([]);
  let showHome = $state(false); // home screen on top of the sheet (the sheet stays in memory)
  let starting = $state(true); // startup flow still deciding what to show first
  let isWelcome = $state(false); // the sheet on screen is the (untouched) welcome sheet
  const sessionId = crypto.randomUUID();
  let rev = 0; // bumped on every user change (what autosave compares against)

  /** Marks the sheet as changed (unsaved) and schedules a recovery snapshot. */
  function touch() {
    dirty = true;
    rev++;
  }

  const anyRunning = $derived(Object.keys(running).length > 0);
  const snap = () => $state.snapshot(sheet) as Sheet;

  // ---------- Tema y título de ventana ----------
  // The theme is app-level (config.json); sheet.settings.theme is only kept for file compatibility.
  let systemDark = $state(true);
  const theme = $derived(resolveTheme(appConfig.theme, systemDark));
  $effect(() => {
    document.documentElement.dataset.theme = theme;
  });
  $effect(() => {
    const t = `${sheet.title || "Sin título"}${dirty ? " •" : ""} — Jaiden`;
    document.title = t;
    try {
      getCurrentWindow().setTitle(t).catch(() => {});
    } catch {
      /* fuera de Tauri */
    }
  });

  // ---------- Deshacer / rehacer (estructura de la hoja) ----------
  // Snapshots of title + cells. Text edits are committed as one step after a pause or when focus
  // leaves the cell, so per-character undo stays inside the editor.
  const history = new SheetHistory();
  let hv = $state(0); // bumped whenever the history changes (it is a plain object)
  let pending: { key: string; label: string; before: SheetSnapshot } | null = null;
  // svelte-ignore state_referenced_locally
  let shadowTitle = sheet.title; // title as of the last committed state
  let editTimer: ReturnType<typeof setTimeout> | undefined;
  const cur = () => snapshotOf(sheet.title, sheet.cells);

  const canUndo = $derived.by(() => (void hv, history.canUndo || pending !== null));
  const canRedo = $derived.by(() => (void hv, history.canRedo));
  const undoLabel = $derived.by(() => (void hv, pending?.label ?? history.undoLabel));
  const redoLabel = $derived.by(() => (void hv, history.redoLabel));

  function flushEdit() {
    clearTimeout(editTimer);
    const p = pending;
    pending = null;
    if (p && !sameSnapshot(p.before, cur())) history.push(p.label, p.before);
    shadowTitle = sheet.title;
    hv++;
  }

  /** Call BEFORE applying a text edit (cell `key` or "title"). Consecutive edits of one target are one step. */
  function beginEdit(key: string, label: string) {
    if (pending && pending.key !== key) flushEdit();
    if (!pending) {
      history.dropRedo();
      pending = { key, label, before: snapshotOf(shadowTitle, sheet.cells) };
    }
    clearTimeout(editTimer);
    editTimer = setTimeout(flushEdit, 1200);
    hv++;
  }

  /** Call BEFORE a structural change. Returns the step id (to tie a toast action to it). */
  function record(label: string): number {
    flushEdit();
    const id = history.push(label, cur());
    hv++;
    return id;
  }

  function restore(to: SheetSnapshot, from: SheetSnapshot) {
    sheet.title = to.title;
    sheet.cells = to.cells.map((c) => ({ ...c }));
    const was = new Map(from.cells.map((c) => [c.id, !!c.isolated]));
    for (const c of to.cells) if (was.has(c.id) && was.get(c.id) !== !!c.isolated) markStaleFrom(c.id);
    shadowTitle = to.title;
    const ids = new Set(to.cells.map((c) => c.id));
    for (const id of Object.keys(outputs)) {
      if (!ids.has(id)) {
        delete outputs[id];
        delete ran[id];
        delete counters[id];
      }
    }
    touch();
    const id = changedCellId(from, to);
    if (id) {
      ui.selectedId = id;
      flashCell(id, 1200);
      tick().then(() =>
        document.querySelector(`[data-cell-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
    }
  }

  function doUndo(): boolean {
    flushEdit();
    const from = cur();
    const step = history.undo(from);
    if (!step) return false;
    restore(step.state, from);
    hv++;
    showToast(`Deshecho: ${step.label}.`, "info", 1800);
    return true;
  }

  function doRedo(): boolean {
    flushEdit();
    const from = cur();
    const step = history.redo(from);
    if (!step) return false;
    restore(step.state, from);
    hv++;
    showToast(`Rehecho: ${step.label}.`, "info", 1800);
    return true;
  }

  const isTextTarget = (t: EventTarget | null) =>
    t instanceof Element && !!t.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), .cm-editor");

  // ---------- Autoguardado y recuperación ----------
  let snapWritten = false; // a snapshot file for this session may exist
  let snapRev = -1; // `rev` of the last snapshot written
  let snapPaused = false; // closing / restarting: no more snapshots
  let snapChain: Promise<void> = Promise.resolve();
  const snapEnqueue = (fn: () => Promise<void>) => (snapChain = snapChain.then(fn).catch(() => {}));

  function saveSnapshot() {
    return snapEnqueue(async () => {
      if (snapPaused || !dirty || rev === snapRev) return;
      const r = rev;
      await recoveryWrite(sessionId, path, sheet.title, sheetToJson(snap(), true));
      snapRev = r;
      snapWritten = true;
    });
  }

  /** Deletes this session's snapshot (clean save, discard, normal close). Safe to call repeatedly. */
  function dropSnapshot() {
    return snapEnqueue(async () => {
      snapRev = -1;
      if (!snapWritten) return;
      await recoveryDelete(sessionId);
      snapWritten = false;
    });
  }

  $effect(() => {
    if (!dirty) dropSnapshot();
  });

  async function recover(e: RecoveryEntry) {
    if (!(await resolveUnsaved())) return;
    try {
      const s = parseSheet(e.sheet);
      loadSheet(s, e.path, true);
      rev++;
      await recoveryDelete(e.sessionId);
      recoveryEntries = recoveryEntries.filter((x) => x.sessionId !== e.sessionId);
      showToast("Hoja recuperada. Guárdala para conservar los cambios.", "success", 6000);
    } catch (err) {
      showToast(`No se pudo recuperar la hoja: ${errMsg(err)}`, "error");
    }
  }

  async function discardRecovery(list: RecoveryEntry[]) {
    for (const e of list) await recoveryDelete(e.sessionId).catch(() => {});
    recoveryEntries = recoveryEntries.filter((x) => !list.some((d) => d.sessionId === x.sessionId));
  }

  // ---------- Ejecución ----------
  function enqueue(fn: () => Promise<void>): Promise<void> {
    queue = queue.then(fn).catch(() => {});
    return queue;
  }

  const SLOW_MS = 5000;
  const STOP_MSG =
    "Se detuvo el cálculo. Las variables se reiniciaron; vuelve a ejecutar las celdas anteriores o usa Ejecutar todo.";

  async function execOne(cell: Cell, g: number) {
    const src = cell.source;
    let out: CellOutput = { items: [], durationMs: 0 };
    if (src.trim()) {
      executingId = cell.id;
      slowTimer = setTimeout(() => {
        if (executingId === cell.id) slowId = cell.id;
      }, SLOW_MS);
      try {
        out = await engine.runCell(src, $state.snapshot(sheet.settings), { isolated: !!cell.isolated });
      } catch (e) {
        if (isCancelled(e)) return; // stopRun() already wrote the output
        out = { items: [{ kind: "error", line: 0, message: errMsg(e) }], durationMs: 0 };
      } finally {
        clearTimeout(slowTimer);
        if (executingId === cell.id) executingId = slowId = null;
      }
    }
    if (g !== gen) return;
    outputs[cell.id] = out;
    ran[cell.id] = src;
    counters[cell.id] = ++execCount;
  }

  function runCell(id: string): Promise<void> {
    const cell = sheet.cells.find((c) => c.id === id);
    if (!cell || cell.type !== "math") return Promise.resolve();
    const g = gen;
    running[id] = true;
    return enqueue(async () => {
      try {
        if (g === gen) await execOne(cell, g);
      } finally {
        delete running[id];
      }
    });
  }

  function runAll(): Promise<void> {
    const g = gen;
    const ids = sheet.cells.filter((c) => c.type === "math").map((c) => c.id);
    for (const id of ids) running[id] = true;
    return enqueue(async () => {
      if (g === gen) engine.reset();
      // Runs are serialized by the queue, so only one "Ejecutar todo" reports progress at a time.
      let done = 0;
      if (g === gen) runProgress = { done, total: ids.length };
      try {
        for (const id of ids) {
          try {
            const c = sheet.cells.find((x) => x.id === id);
            if (c && g === gen) await execOne(c, g);
          } finally {
            delete running[id];
            if (g === gen) runProgress = { done: ++done, total: ids.length };
          }
        }
      } finally {
        runProgress = null;
      }
    });
  }

  /**
   * Stop button (cell or top bar): cancels the computation in progress and everything queued.
   * The engine restarts empty, so every previous output is marked stale (they no longer match
   * the engine state) and the user is told to run the cells again.
   */
  function stopRun() {
    if (!anyRunning) return;
    const id = executingId;
    gen++; // queued cells are skipped
    engine.cancel();
    clearTimeout(slowTimer);
    executingId = slowId = null;
    running = {};
    runProgress = null;
    ran = {};
    const cell = id ? sheet.cells.find((c) => c.id === id) : undefined;
    if (cell) {
      outputs[cell.id] = { items: [{ kind: "error", line: 0, message: STOP_MSG }], durationMs: 0 };
      ran[cell.id] = cell.source;
    }
    showToast(STOP_MSG, "info", 8000);
  }

  function loadSheet(s: Sheet, p: string | null, isDirty: boolean) {
    gen++;
    clearTimeout(editTimer);
    pending = null;
    history.clear();
    shadowTitle = s.title;
    hv++;
    isWelcome = false;
    showHome = false;
    if (executingId) {
      // A long computation from the previous sheet would delay the new one: drop it.
      engine.cancel();
      clearTimeout(slowTimer);
      executingId = slowId = null;
    }
    sheet = s;
    path = p;
    dirty = isDirty;
    outputs = {};
    ran = {};
    counters = {};
    running = {};
    execCount = 0;
    ui.selectedId = null;
    requestFocus(null);
    runAll();
  }

  // ---------- Archivo ----------
  /** Shows the Guardar / No guardar / Cancelar dialog. Escape and the close X resolve "cancel". */
  function askSaveChanges(): Promise<SaveChoice> {
    return new Promise((resolve) => {
      confirm = {
        title: "¿Guardar los cambios?",
        message: `"${sheet.title || "Sin título"}" tiene cambios sin guardar.`,
        resolve: (choice) => {
          confirm = null;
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
  async function resolveUnsaved(): Promise<boolean> {
    if (busy || confirm) return false;
    if (!dirty) return true;
    busy = true;
    try {
      const choice = await askSaveChanges();
      if (choice === "cancel") return false;
      if (choice === "discard") return true;
      return await doSave();
    } finally {
      busy = false;
    }
  }

  /** Inicio ⇄ hoja. Going home never discards anything: the sheet stays in memory. */
  function toggleHome() {
    if (showHome) {
      if (returnable) showHome = false;
    } else {
      showHome = true;
    }
  }
  const returnable = $derived(dirty || path !== null || isWelcome);

  async function doNew() {
    if (!(await resolveUnsaved())) return;
    loadSheet(newSheet("Sin título", appConfig.sheetDefaults), null, false);
    if (sheet.cells.length === 0) sheet.cells.push(newCell("math"));
  }

  function showWelcome() {
    loadSheet(welcomeSheet(appConfig.sheetDefaults), null, false);
    isWelcome = true;
  }

  async function doWelcome() {
    if (!(await resolveUnsaved())) return;
    showWelcome();
  }

  async function doOpenRecent(p: string, missing: boolean) {
    const gone = () => {
      forgetRecent(p);
      showToast(`No se encontró «${fileName(p)}»; se quitó de la lista.`, "error");
    };
    if (missing) return gone();
    if (!(await resolveUnsaved())) return;
    const done = startBusy(`Abriendo «${fileName(p)}»…`);
    try {
      const r = await openSheetPath(p);
      loadSheet(r.sheet, r.kind === "jaiden" ? r.path : null, false);
      rememberRecent(r.path);
    } catch (e) {
      let exists = true;
      try {
        exists = (await pathsExist([p]))[0] !== false;
      } catch {
        /* sin Tauri */
      }
      if (exists) showToast(errMsg(e), "error");
      else gone();
    } finally {
      done();
    }
  }

  async function doOpen() {
    if (!(await resolveUnsaved())) return;
    let done = () => {};
    try {
      const r = await openSheetDialog(() => (done = startBusy("Abriendo la hoja…")));
      if (!r) return;
      loadSheet(r.sheet, r.kind === "jaiden" ? r.path : null, false);
      rememberRecent(r.path);
    } catch (e) {
      showToast(errMsg(e), "error");
    } finally {
      done();
    }
  }

  /** Returns true only if the sheet was actually written (not cancelled, no error). */
  async function doSaveAs(): Promise<boolean> {
    let done = () => {};
    try {
      const old = path;
      const p = await saveSheetAsDialog(snap(), sheet.title, appConfig.compressSheets, () => (done = startBusy("Guardando…")));
      if (!p) return false;
      path = p;
      // Pinned and grouped references follow the sheet to its new path.
      if (old && old !== p) await followSavedAs(old, p);
      rememberRecent(p);
      dirty = false;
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
  async function doSave(): Promise<boolean> {
    if (!path) return doSaveAs();
    const done = startBusy("Guardando…");
    try {
      await saveSheet(snap(), path, appConfig.compressSheets);
      dirty = false;
      showToast("Hoja guardada.", "success", 2200);
      return true;
    } catch (e) {
      showToast(errMsg(e), "error");
      return false;
    } finally {
      done();
    }
  }

  // ---------- Cierre de ventana (X, Alt+F4, cierre del SO) ----------
  async function closeFlow() {
    if (!(await resolveUnsaved())) return; // cancelled or save failed: stay open
    snapPaused = true;
    await dropSnapshot(); // normal close (also after "No guardar"): nothing to recover
    try {
      // destroy() does not re-emit close-requested, so this cannot loop.
      await getCurrentWindow().destroy();
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }

  /** Restart (apply a new memory limit) through the same Guardar / No guardar / Cancelar flow. */
  async function doRestart() {
    if (busy || confirm) return;
    try {
      if (!(await resolveUnsaved())) return;
      restarting = true; // app.restart() does not go through the close flow, but be safe
      snapPaused = true;
      await dropSnapshot();
      await restartApp();
    } catch (e) {
      restarting = false;
      snapPaused = false;
      showToast(errMsg(e), "error");
    }
  }

  function onWindowCloseRequested(event: CloseRequestedEvent) {
    if (restarting) return;
    if (busy || confirm) {
      event.preventDefault(); // already asking the user
      return;
    }
    if (!dirty) return; // nothing unsaved: let the window close
    event.preventDefault();
    closeFlow();
  }

  async function doExport() {
    let done = () => {};
    try {
      const outs = $state.snapshot(outputs) as Record<string, CellOutput>;
      const p = await exportMarkdownDialog(snap(), outs, {
        plotPng: (cellId, i) => {
          const item = outs[cellId]?.items[i];
          if (!item || (item.kind !== "plot" && item.kind !== "plot3d")) return Promise.reject(new Error("Gráfico no disponible."));
          return anyPlotToPngBytes(item, { width: 1600, height: 900, theme: "light", key: `${cellId}:${i}` });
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

  const nextFrames = (n: number) =>
    new Promise<void>((resolve) => {
      const step = (k: number) => (k <= 0 ? resolve() : requestAnimationFrame(() => step(k - 1)));
      step(n);
    });

  async function doExportPdf() {
    if (ui.printing) return;
    let restore = () => {};
    let delay = 0;
    let done = () => {};
    try {
      const p = await pickPdfPath(sheet.title || "Sin título");
      if (!p) return;
      done = startBusy("Exportando PDF…", true);
      // Hoja oscura: el PDF lleva el fondo también en los márgenes (pdf_background.rs).
      const background = theme === "dark" ? sheetBackgroundHex() : null;
      ui.printing = true;
      document.documentElement.classList.add("printing");
      await tick();
      restore = await preparePlotsForPrint();
      await nextFrames(2);
      const r = await exportPdf(p, background ?? undefined);
      if (r.direct) showToast(`PDF guardado en ${p}`, "success", 4500);
      else {
        delay = 1500;
        showToast('Se abrió el diálogo de impresión: elige "Guardar como PDF".', "info", 6000);
      }
    } catch (e) {
      showToast(errMsg(e), "error");
    } finally {
      if (delay) await new Promise((r) => setTimeout(r, delay));
      restore();
      document.documentElement.classList.remove("printing");
      ui.printing = false;
      done();
    }
  }

  // ---------- Edición de celdas ----------
  function insertCell(index: number, type: CellType, source = "", label = "añadir celda"): string {
    record(label);
    const c = newCell(type, source);
    sheet.cells.splice(index, 0, c);
    touch();
    requestFocus(c.id);
    return c.id;
  }

  function moveCell(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= sheet.cells.length) return;
    record("mover celda");
    const [c] = sheet.cells.splice(i, 1);
    sheet.cells.splice(j, 0, c);
    touch();
  }

  /** The context of this cell and of every math cell after it changed: their outputs are stale. */
  function markStaleFrom(id: string) {
    const i = sheet.cells.findIndex((c) => c.id === id);
    for (const c of sheet.cells.slice(Math.max(i, 0))) if (c.type === "math") delete ran[c.id];
  }

  function toggleIsolated(c: Cell) {
    if (c.type !== "math") return;
    record(c.isolated ? "dejar de aislar celda" : "aislar celda");
    if (c.isolated) delete c.isolated;
    else c.isolated = true;
    markStaleFrom(c.id);
    touch();
  }

  function toggleType(c: Cell) {
    if (!isKnownCellType(c.type)) return;
    record("cambiar tipo de celda");
    c.type = c.type === "math" ? "markdown" : "math";
    delete c.isolated;
    delete outputs[c.id];
    delete ran[c.id];
    delete counters[c.id];
    touch();
    requestFocus(c.id);
  }

  function deleteCell(i: number) {
    const step = record("eliminar celda");
    const [c] = sheet.cells.splice(i, 1);
    delete outputs[c.id];
    delete ran[c.id];
    delete counters[c.id];
    touch();
    const n = sheet.cells[Math.min(i, sheet.cells.length - 1)];
    requestFocus(n ? n.id : null);
    showToast("Celda eliminada.", "info", 7000, {
      label: "Deshacer",
      run: () => {
        if (history.topId === step) doUndo();
        else showToast("Ya no se puede deshacer esa eliminación.", "info", 2500);
      },
    });
  }

  function dupCell(i: number) {
    const c = sheet.cells[i];
    const id = insertCell(i + 1, c.type as CellType, c.source, "duplicar celda");
    const copy = sheet.cells.find((x) => x.id === id);
    if (copy && c.isolated) copy.isolated = true;
    if (copy && c.extra) copy.extra = structuredClone($state.snapshot(c.extra));
  }

  function onRun(i: number, mode: "stay" | "next" | "below") {
    const c = sheet.cells[i];
    if (c.type === "math") runCell(c.id);
    if (mode === "below") insertCell(i + 1, "math");
    else if (mode === "next") focusNext(i);
  }

  function focusNext(i: number) {
    const n = sheet.cells[i + 1];
    if (n) requestFocus(n.id);
    else insertCell(i + 1, "math");
  }

  // ---------- Asistente de IA ----------
  function toggleAi() {
    aiOpen = !aiOpen;
    if (!aiOpen) requestFocus(ui.selectedId);
  }
  function openAiSettings() {
    settingsSection = "ai";
    showSettings = true;
  }
  function openAiPermissions() {
    settingsSection = "ai-permissions";
    showSettings = true;
  }
  function aiView(): SheetView {
    const s = $state.snapshot(sheet) as Sheet;
    return {
      title: s.title,
      imaginaryUnit: s.settings.imaginaryUnit,
      cells: s.cells,
      outputs: $state.snapshot(outputs) as Record<string, CellOutput>,
      focusedId: ui.selectedId,
    };
  }
  const aiContext = (): string => serializeSheet(aiView());
  function revealCell(id: string) {
    if (!sheet.cells.some((c) => c.id === id)) return;
    requestFocus(id);
    flashCell(id, 1200);
    tick().then(() => document.querySelector(`[data-cell-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }
  // The assistant's tools act on the sheet through these. Every mutation takes an undo step
  // (record) and marks the sheet dirty (touch), exactly like a user edit, so Ctrl+Z reverts it.
  // `evaluate` runs in a separate scratch engine and never touches the sheet or its engine.
  const scratch = createScratchEvaluator(() => createEngine());
  const aiHost: ToolHost = {
    view: aiView,
    insertCell(index, type, source, isolated) {
      record("insertar celda (asistente)");
      const c = newCell(type, source);
      if (isolated) c.isolated = true;
      sheet.cells.splice(index, 0, c);
      touch();
      flashCell(c.id);
      return c.id;
    },
    editCell(id, source) {
      const c = sheet.cells.find((x) => x.id === id);
      if (!c) throw new Error("La celda ya no existe.");
      record("editar celda (asistente)");
      c.source = source;
      touch();
      flashCell(id);
    },
    deleteCell(id) {
      const i = sheet.cells.findIndex((x) => x.id === id);
      if (i < 0) throw new Error("La celda ya no existe.");
      record("eliminar celda (asistente)");
      sheet.cells.splice(i, 1);
      delete outputs[id];
      delete ran[id];
      delete counters[id];
      touch();
    },
    async runCells(ids) {
      const g = gen;
      const targets = ids ?? sheet.cells.filter((c) => c.type === "math").map((c) => c.id);
      if (ids === null) await runAll();
      else for (const id of ids) await runCell(id);
      if (g !== gen) throw new Error("La ejecución se detuvo antes de terminar.");
      return targets.map((id) => ({ id, output: outputs[id] ? ($state.snapshot(outputs[id]) as CellOutput) : undefined }));
    },
    evaluate: (expr) =>
      scratch.evaluate(
        expr,
        sheet.cells.filter((c) => c.type === "math").map((c) => ({ source: c.source, isolated: !!c.isolated })),
        $state.snapshot(sheet.settings) as Sheet["settings"],
      ),
    webFetch: aiWebFetch,
    cancelRun() {
      scratch.cancel();
      if (anyRunning) stopRun();
    },
  };
  setToolHost(aiHost);
  /** Inserts a proposed cell after the selected one (or at the end). Never runs it. */
  function insertFromAi(kind: CodeBlockKind, code: string) {
    const sel = ui.selectedId ? sheet.cells.findIndex((c) => c.id === ui.selectedId) : -1;
    const at = sel >= 0 ? sel + 1 : sheet.cells.length;
    const id = insertCell(at, kind === "nerdamer" ? "math" : "markdown", code, "insertar celda del asistente");
    flashCell(id);
    showToast("Celda insertada (sin ejecutar).", "success", 2000);
  }

  function onScheme(e: MediaQueryListEvent) {
    systemDark = e.matches;
  }

  // ---------- Atajos ----------
  onMount(() => {
    let unlistenClose: (() => void) | null = null;
    let mounted = true;
    try {
      getCurrentWindow()
        .onCloseRequested(onWindowCloseRequested)
        .then((u) => {
          if (mounted) unlistenClose = u;
          else u();
        })
        .catch(() => {});
    } catch {
      /* fuera de Tauri */
    }

    // Config first (new-sheet defaults), then show any recovery notice once.
    try {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      systemDark = mq.matches;
      mq.addEventListener("change", onScheme);
    } catch {
      /* sin matchMedia */
    }
    Promise.all([loadAppConfig(), refreshAiConfig()]).then(startup).catch(() => (starting = false));
    async function startup() {
      try {
      // The welcome sheet is still untouched: give it the user's defaults too.
      if (!dirty && path === null) Object.assign(sheet.settings, { ...appConfig.sheetDefaults, protectedNames: [...appConfig.sheetDefaults.protectedNames] });
      try {
        for (const w of await takeConfigWarnings()) showToast(w, "info", 12000);
      } catch {
        /* fuera de Tauri */
      }
      // A sheet passed on the command line (file association) replaces the welcome sheet.
      let launchPath: string | null = null;
      try {
        launchPath = await getLaunchPath();
      } catch {
        /* fuera de Tauri */
      }
      if (launchPath && !dirty && path === null) await doOpenRecent(launchPath, false);
      // Crashed sessions next; otherwise the welcome sheet on the very first launch.
      try {
        const found = await recoveryList(sessionId);
        if (found.length > 0) {
          recoveryEntries = found;
          starting = false;
          return;
        }
      } catch {
        /* fuera de Tauri */
      }
      if (launchPath) return;
      if (appConfig.loaded && !appConfig.welcomeShown && !dirty && path === null) {
        showWelcome();
        updateAppConfig({ welcomeShown: true }).catch(() => {});
      } else if (appConfig.loaded && !dirty && path === null) {
        showHome = true; // not the first launch, nothing passed or to recover: start at Inicio
      }
      } finally {
        starting = false;
      }
    }

    const snapTimer = setInterval(saveSnapshot, 5000);
    const onhide = () => {
      if (document.hidden) saveSnapshot();
    };
    window.addEventListener("blur", saveSnapshot);
    document.addEventListener("visibilitychange", onhide);

    let unlistenMem: (() => void) | null = null;
    try {
      listen<{ currentMb: number; limitMb: number | null }>("memory-usage", (e) =>
        onMemoryUsage(e.payload.currentMb, e.payload.limitMb),
      )
        .then((u) => {
          if (mounted) unlistenMem = u;
          else u();
        })
        .catch(() => {});
    } catch {
      /* fuera de Tauri */
    }

    const onkey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      let fn: (() => void) | null = null;
      if (k === "h" && e.shiftKey) {
        e.preventDefault();
        if (!busy && !confirm && !showSettings && !showCheatsheet && !recoveryEntries.length) toggleHome();
        return;
      }
      // On the home screen the sheet is hidden: only New and Open apply.
      if (showHome && !((k === "n" || k === "o") && !e.shiftKey)) return;
      if (k === "a" && e.shiftKey) {
        e.preventDefault();
        if (!busy && !confirm && !showSettings && !showCheatsheet) toggleAi();
        return;
      }
      if (k === "z" || (k === "y" && !e.shiftKey)) {
        // Inside an editor / input the native undo wins; otherwise it acts on the sheet.
        if (isTextTarget(e.target) || busy || confirm || showSettings || showCheatsheet || recoveryEntries.length) return;
        e.preventDefault();
        if (k === "y" || e.shiftKey) doRedo();
        else doUndo();
        return;
      }
      if (k === "n" && !e.shiftKey) fn = doNew;
      else if (k === "o" && !e.shiftKey) fn = doOpen;
      else if (k === "s") fn = e.shiftKey ? doSaveAs : doSave;
      else if (k === "p" && !e.shiftKey) fn = doExportPdf;
      else if (k === "enter" && e.shiftKey) fn = runAll;
      if (fn) {
        e.preventDefault();
        if (!busy && !confirm) fn(); // never stack a second dialog or save flow
      }
    };
    window.addEventListener("keydown", onkey, true);
    return () => {
      try {
        window.matchMedia("(prefers-color-scheme: dark)").removeEventListener("change", onScheme);
      } catch {
        /* nada */
      }
      mounted = false;
      clearInterval(snapTimer);
      window.removeEventListener("blur", saveSnapshot);
      document.removeEventListener("visibilitychange", onhide);
      clearTimeout(editTimer);
      unlistenClose?.();
      unlistenMem?.();
      window.removeEventListener("keydown", onkey, true);
    };
  });
</script>

<div class="app">
  <TopBar
    bind:title={sheet.title}
    {dirty}
    {theme}
    running={anyRunning}
    progress={runProgress}
    ontitle={() => {
      beginEdit("title", "cambiar título");
      touch();
    }}
    onnew={doNew}
    onopen={doOpen}
    onhome={toggleHome}
    homeActive={showHome || starting}
    recent={appConfig.recentFiles}
    onopenrecent={doOpenRecent}
    onclearrecent={clearRecent}
    onwelcome={doWelcome}
    oncheatsheet={() => (showCheatsheet = true)}
    {canUndo}
    {canRedo}
    {undoLabel}
    {redoLabel}
    onundo={doUndo}
    onredo={doRedo}
    onsave={doSave}
    onsaveas={doSaveAs}
    onexport={doExport}
    onexportpdf={doExportPdf}
    onrunall={runAll}
    onstop={stopRun}
    onsettings={() => {
      settingsSection = undefined;
      showSettings = true;
    }}
    onai={toggleAi}
    {aiOpen}
    ontheme={() => {
      updateAppConfig({ theme: theme === "dark" ? "light" : "dark" }).catch((e) => showToast(errMsg(e), "error"));
    }}
  />

  <div class="body">
  {#if starting}
    <div class="scroll boot" aria-busy="true"><span class="spinner lg delayed" role="status" aria-label="Cargando"></span></div>
  {:else if showHome}
    <Home
      returnTitle={returnable ? sheet.title : null}
      returnDirty={dirty}
      onreturn={() => (showHome = false)}
      onnew={doNew}
      onopen={doOpen}
      onopenpath={(p) => doOpenRecent(p, false)}
      onwelcome={doWelcome}
    />
  {:else}
  <main class="scroll" onfocusout={flushEdit}>
    <div class="sheet">
      <h1 class="print-title">{sheet.title || "Sin título"}</h1>
      {#if sheet.cells.length === 0}
        <Inserter always oninsert={(t) => insertCell(0, t)} />
      {/if}
      {#each sheet.cells as cell, i (cell.id)}
        {#if i > 0}<Inserter oninsert={(t) => insertCell(i, t)} />{/if}
        <CellView
          {cell}
          first={i === 0}
          last={i === sheet.cells.length - 1}
          output={outputs[cell.id]}
          stale={cell.id in outputs && ran[cell.id] !== cell.source}
          running={!!running[cell.id]}
          slow={slowId === cell.id}
          onstop={stopRun}
          execNum={counters[cell.id]}
          autoRun={sheet.settings.autoRun}
          completions={() => engine.completions()}
          onchange={(v) => {
            beginEdit(cell.id, "editar celda");
            cell.source = v;
            touch();
          }}
          onrun={(m) => onRun(i, m)}
          onmove={(d) => moveCell(i, d)}
          ontoggle={() => toggleType(cell)}
          onisolate={() => toggleIsolated(cell)}
          ondup={() => dupCell(i)}
          ondelete={() => deleteCell(i)}
          onnext={() => focusNext(i)}
        />
      {/each}
      {#if sheet.cells.length > 0}
        <Inserter always oninsert={(t) => insertCell(sheet.cells.length, t)} />
      {/if}
    </div>
  </main>
  {/if}
  {#if aiOpen && !showHome}
    <AiPanel buildContext={aiContext} oninsert={insertFromAi} onsettings={openAiSettings} onpermissions={openAiPermissions} onreveal={revealCell} onclose={toggleAi} />
  {/if}
  </div>
</div>

{#if showCheatsheet}
  <CheatsheetModal onclose={() => (showCheatsheet = false)} />
{/if}
{#if showSettings}
  <SettingsModal settings={sheet.settings} section={settingsSection} onclose={() => (showSettings = false)} onchange={touch} onrestart={doRestart} />
{/if}
{#if recoveryEntries.length > 0}
  <RecoveryDialog
    entries={recoveryEntries}
    onrecover={recover}
    ondiscard={(e) => discardRecovery([e])}
    ondiscardall={() => discardRecovery(recoveryEntries)}
    onclose={() => (recoveryEntries = [])}
  />
{/if}
{#if confirm}
  <ConfirmDialog title={confirm.title} message={confirm.message} onchoose={confirm.resolve} />
{/if}
<BusyIndicator />
<Toasts />

<style>
  .app { display: flex; flex-direction: column; height: 100vh; }
  .body { flex: 1; display: flex; min-height: 0; position: relative; }
  .scroll { flex: 1; min-width: 0; overflow-y: auto; }
  .boot { display: grid; place-items: center; color: var(--muted); }
  /* Readable column that grows on wide screens (plots and long results use the extra width). */
  .sheet { max-width: 940px; margin: 0 auto; padding: 28px 24px 30vh; }
  @media (min-width: 1600px) { .sheet { max-width: 1080px; } }
  @media (max-width: 640px) { .sheet { padding: 16px 10px 30vh; } }
</style>
