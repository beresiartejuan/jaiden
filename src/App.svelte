<script lang="ts">
  import { onMount, tick } from "svelte";
  import { getCurrentWindow, type CloseRequestedEvent } from "@tauri-apps/api/window";
  import { type Cell, type CellOutput, type CellType, type Sheet } from "./lib/types";
  import { createEngine, isCancelled } from "./lib/engine";
  import {
    newCell,
    newSheet,
    openSheetDialog,
    saveSheet,
    saveSheetAsDialog,
    exportMarkdownDialog,
    pickPdfPath,
  } from "./lib/sheet";
  import { exportPdf, restartApp, takeConfigWarnings } from "./lib/api";
  import { appConfig, loadAppConfig, resolveTheme, rememberRecent, updateAppConfig } from "./lib/appConfig.svelte";
  import { listen } from "@tauri-apps/api/event";
  import { anyPlotToPngBytes, preparePlotsForPrint } from "./lib/ui/plotExport";
  import { ui, requestFocus, showToast, errMsg, onMemoryUsage, flashCell } from "./lib/ui/state.svelte";
  import TopBar from "./lib/components/TopBar.svelte";
  import CellView from "./lib/components/Cell.svelte";
  import Inserter from "./lib/components/Inserter.svelte";
  import SettingsModal from "./lib/components/SettingsModal.svelte";
  import ConfirmDialog from "./lib/components/ConfirmDialog.svelte";
  import AiPanel from "./lib/components/AiPanel.svelte";
  import { serializeSheet } from "./lib/ai/context";
  import { refreshAiConfig } from "./lib/ai/config.svelte";
  import type { CodeBlockKind } from "./lib/ai/prompt";
  import Toasts from "./lib/components/Toasts.svelte";

  const engine = createEngine();

  function welcome(): Sheet {
    const s = newSheet("Bienvenida a Jaiden");
    s.cells = [
      newCell(
        "markdown",
        "# Bienvenida a Jaiden\n\nUn cuaderno de matemáticas ligero: escribe expresiones, obtén resultados **exactos** en LaTeX y grafica funciones.\n\nPor ejemplo, el teorema fundamental del cálculo: $$\\int_a^b f'(x)\\,dx = f(b) - f(a)$$\n\nAbajo, define una función y explórala simbólicamente. Las celdas comparten variables y funciones.",
      ),
      newCell("math", "# Define una función\nf(x) = x^3 - 3*x"),
      newCell("math", "diff(f(x), x)\nintegrate(f(x), x)"),
      newCell("math", "# Puntos críticos\nsolve(diff(f(x), x), x)"),
      newCell("math", "plot(f(x), diff(f(x), x), x, -3, 3)"),
      newCell("math", "# Integral numérica (el integrando de Gauss)\nnintegrate(e^(-x^2), x, -inf, inf)"),
      newCell(
        "markdown",
        "## Atajos\n\n- **Shift+Enter**: ejecuta la celda y pasa a la siguiente\n- **Ctrl+Enter**: ejecuta y permanece en la celda\n- **Alt+Enter**: ejecuta e inserta una celda debajo\n- **Ctrl+Shift+Enter**: ejecuta toda la hoja\n- **Ctrl+S** guarda, **Ctrl+P** exporta a PDF, **Ctrl+O** abre, **Ctrl+N** crea una hoja nueva\n- En los gráficos: rueda para acercar en X, **Mayús+rueda** en Y, **Ctrl+rueda** en ambos ejes, arrastra para mover, doble clic para restablecer\n\nHaz doble clic en un texto para editarlo; **Esc** o **Shift+Enter** lo renderiza.",
      ),
    ];
    return s;
  }

  let sheet = $state<Sheet>(welcome());
  let path = $state<string | null>(null);
  let dirty = $state(false);
  let outputs = $state<Record<string, CellOutput>>({});
  let ran = $state<Record<string, string>>({});
  let counters = $state<Record<string, number>>({});
  let running = $state<Record<string, boolean>>({});
  /** Cell whose computation is in progress in the engine (not just queued), and whether it is slow. */
  let executingId: string | null = null;
  let slowId = $state<string | null>(null);
  let slowTimer: ReturnType<typeof setTimeout> | undefined;
  let execCount = 0;
  let gen = 0;
  let queue: Promise<void> = Promise.resolve();
  let showSettings = $state(false);
  let settingsSection = $state<"ai" | undefined>(undefined);
  let aiOpen = $state(false);
  type SaveChoice = "save" | "discard" | "cancel";
  let confirm = $state<{ title: string; message: string; resolve: (choice: SaveChoice) => void } | null>(null);
  let restarting = false; // app restart in progress: let the window close
  let busy = false; // an unsaved-changes flow (ask + save) is in progress: no second one may start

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
        out = await engine.runCell(src, $state.snapshot(sheet.settings));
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
      for (const id of ids) {
        try {
          const c = sheet.cells.find((x) => x.id === id);
          if (c && g === gen) await execOne(c, g);
        } finally {
          delete running[id];
        }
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

  async function doNew() {
    if (!(await resolveUnsaved())) return;
    loadSheet(newSheet("Sin título", appConfig.sheetDefaults), null, false);
    if (sheet.cells.length === 0) sheet.cells.push(newCell("math"));
  }

  async function doOpen() {
    if (!(await resolveUnsaved())) return;
    try {
      const r = await openSheetDialog();
      if (!r) return;
      loadSheet(r.sheet, r.kind === "jaiden" ? r.path : null, false);
      rememberRecent(r.path);
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }

  /** Returns true only if the sheet was actually written (not cancelled, no error). */
  async function doSaveAs(): Promise<boolean> {
    try {
      const p = await saveSheetAsDialog(snap(), sheet.title, appConfig.compressSheets);
      if (!p) return false;
      path = p;
      rememberRecent(p);
      dirty = false;
      showToast("Hoja guardada.", "success", 2200);
      return true;
    } catch (e) {
      showToast(errMsg(e), "error");
      return false;
    }
  }

  /** Returns true only if the sheet was actually written (not cancelled, no error). */
  async function doSave(): Promise<boolean> {
    if (!path) return doSaveAs();
    try {
      await saveSheet(snap(), path, appConfig.compressSheets);
      dirty = false;
      showToast("Hoja guardada.", "success", 2200);
      return true;
    } catch (e) {
      showToast(errMsg(e), "error");
      return false;
    }
  }

  // ---------- Cierre de ventana (X, Alt+F4, cierre del SO) ----------
  async function closeFlow() {
    if (!(await resolveUnsaved())) return; // cancelled or save failed: stay open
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
      await restartApp();
    } catch (e) {
      restarting = false;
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
    try {
      const outs = $state.snapshot(outputs) as Record<string, CellOutput>;
      const p = await exportMarkdownDialog(snap(), outs, {
        plotPng: (cellId, i) => {
          const item = outs[cellId]?.items[i];
          if (!item || (item.kind !== "plot" && item.kind !== "plot3d")) return Promise.reject(new Error("Gráfico no disponible."));
          return anyPlotToPngBytes(item, { width: 1600, height: 900, theme: "light", key: `${cellId}:${i}` });
        },
      });
      if (p) showToast("Markdown exportado.", "success", 2500);
    } catch (e) {
      showToast(errMsg(e), "error");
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
    try {
      const p = await pickPdfPath(sheet.title || "Sin título");
      if (!p) return;
      ui.printing = true;
      document.documentElement.classList.add("printing");
      await tick();
      restore = await preparePlotsForPrint();
      await nextFrames(2);
      const r = await exportPdf(p);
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
    }
  }

  // ---------- Edición de celdas ----------
  function insertCell(index: number, type: CellType, source = ""): string {
    const c = newCell(type, source);
    sheet.cells.splice(index, 0, c);
    dirty = true;
    requestFocus(c.id);
    return c.id;
  }

  function moveCell(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= sheet.cells.length) return;
    const [c] = sheet.cells.splice(i, 1);
    sheet.cells.splice(j, 0, c);
    dirty = true;
  }

  function toggleType(c: Cell) {
    c.type = c.type === "math" ? "markdown" : "math";
    delete outputs[c.id];
    delete ran[c.id];
    delete counters[c.id];
    dirty = true;
    requestFocus(c.id);
  }

  function deleteCell(i: number) {
    const [c] = sheet.cells.splice(i, 1);
    delete outputs[c.id];
    delete ran[c.id];
    delete counters[c.id];
    dirty = true;
    const n = sheet.cells[Math.min(i, sheet.cells.length - 1)];
    requestFocus(n ? n.id : null);
  }

  function dupCell(i: number) {
    const c = sheet.cells[i];
    insertCell(i + 1, c.type, c.source);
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
  function aiContext(): string {
    const s = $state.snapshot(sheet) as Sheet;
    return serializeSheet({
      title: s.title,
      imaginaryUnit: s.settings.imaginaryUnit,
      cells: s.cells,
      outputs: $state.snapshot(outputs) as Record<string, CellOutput>,
      focusedId: ui.selectedId,
    });
  }
  /** Inserts a proposed cell after the selected one (or at the end). Never runs it. */
  function insertFromAi(kind: CodeBlockKind, code: string) {
    const sel = ui.selectedId ? sheet.cells.findIndex((c) => c.id === ui.selectedId) : -1;
    const at = sel >= 0 ? sel + 1 : sheet.cells.length;
    const id = insertCell(at, kind === "nerdamer" ? "math" : "markdown", code);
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
    Promise.all([loadAppConfig(), refreshAiConfig()]).then(async () => {
      // The welcome sheet is still untouched: give it the user's defaults too.
      if (!dirty && path === null) Object.assign(sheet.settings, appConfig.sheetDefaults);
      try {
        for (const w of await takeConfigWarnings()) showToast(w, "info", 12000);
      } catch {
        /* fuera de Tauri */
      }
    });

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
      if (k === "a" && e.shiftKey) {
        e.preventDefault();
        if (!busy && !confirm && !showSettings) toggleAi();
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
    ontitle={() => (dirty = true)}
    onnew={doNew}
    onopen={doOpen}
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
  <main class="scroll">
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
            cell.source = v;
            dirty = true;
          }}
          onrun={(m) => onRun(i, m)}
          onmove={(d) => moveCell(i, d)}
          ontoggle={() => toggleType(cell)}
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
  {#if aiOpen}
    <AiPanel buildContext={aiContext} oninsert={insertFromAi} onsettings={openAiSettings} onclose={toggleAi} />
  {/if}
  </div>
</div>

{#if showSettings}
  <SettingsModal settings={sheet.settings} section={settingsSection} onclose={() => (showSettings = false)} onchange={() => (dirty = true)} onrestart={doRestart} />
{/if}
{#if confirm}
  <ConfirmDialog title={confirm.title} message={confirm.message} onchoose={confirm.resolve} />
{/if}
<Toasts />

<style>
  .app { display: flex; flex-direction: column; height: 100vh; }
  .body { flex: 1; display: flex; min-height: 0; position: relative; }
  .scroll { flex: 1; min-width: 0; overflow-y: auto; }
  .sheet { max-width: 920px; margin: 0 auto; padding: 28px 24px 30vh; }
</style>
