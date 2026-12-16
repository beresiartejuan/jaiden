<script lang="ts">
  // Composition of the app: the open sheet (SheetSession), its file flows (FileActions), crash
  // recovery, shortcuts and the window. The logic lives in lib/sheet and lib/app.
  import { onMount } from "svelte";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { listen } from "@tauri-apps/api/event";
  import { createEngine } from "./lib/engine";
  import { recoveryDelete, recoveryWrite, type MemoryUsage } from "./lib/api";
  import { appConfig, clearRecent, loadAppConfig, resolveTheme, updateAppConfig } from "./lib/appConfig.svelte";
  import { serializeSheet } from "./lib/sheet/model";
  import { SheetSession } from "./lib/sheet/session.svelte";
  import { FileActions } from "./lib/app/fileActions.svelte";
  import { Updates } from "./lib/app/updater.svelte";
  import { AUTO_CHECK_DELAY_MS } from "./lib/app/updates";
  import { RecoverySnapshots, SNAPSHOT_INTERVAL_MS } from "./lib/app/recovery";
  import { editorHistoryDepths } from "./lib/ui/editor";
  import { isTextTarget, resolveShortcut, type ShortcutAction } from "./lib/app/shortcuts";
  import { exportSheetPdf } from "./lib/app/printPdf";
  import { createAiHost, insertProposedCell, revealCell, sheetContext } from "./lib/app/aiHost.svelte";
  import { startup } from "./lib/app/startup";
  import { subscribe } from "./lib/app/tauri";
  import { refreshAiConfig } from "./lib/ai/config.svelte";
  import { setToolHost } from "./lib/ai/chat.svelte";
  import { ui, requestFocus, showToast, errMsg, onMemoryUsage } from "./lib/ui/state.svelte";
  import TopBar from "./lib/components/TopBar.svelte";
  import CellView from "./lib/components/Cell.svelte";
  import Inserter from "./lib/components/Inserter.svelte";
  import SettingsModal from "./lib/components/SettingsModal.svelte";
  import CheatsheetModal from "./lib/components/CheatsheetModal.svelte";
  import ConfirmDialog from "./lib/components/ConfirmDialog.svelte";
  import RecoveryDialog from "./lib/components/RecoveryDialog.svelte";
  import Home from "./lib/components/Home.svelte";
  import AiPanel from "./lib/components/AiPanel.svelte";
  import Toasts from "./lib/components/Toasts.svelte";
  import BusyIndicator from "./lib/components/BusyIndicator.svelte";
  import UpdateBanner from "./lib/components/UpdateBanner.svelte";
  import AboutDialog from "./lib/components/AboutDialog.svelte";

  const engine = createEngine();
  const session = new SheetSession(engine);
  const { runs, history } = session;
  const sessionId = crypto.randomUUID();
  const snapshots = new RecoverySnapshots(
    {
      write: () => recoveryWrite(sessionId, session.path, session.sheet.title, serializeSheet(session.snapshot(), true)),
      remove: () => recoveryDelete(sessionId),
    },
    () => session,
  );
  const files = new FileActions(session, snapshots, () => (showHome = false));
  const updates = new Updates(() => files.restart());

  let showSettings = $state(false);
  let showCheatsheet = $state(false);
  let showAbout = $state(false);
  let settingsSection = $state<"ai" | "ai-permissions" | undefined>(undefined);
  let aiOpen = $state(false);
  let showHome = $state(false); // home screen on top of the sheet (the sheet stays in memory)
  let starting = $state(true); // startup flow still deciding what to show first

  // ---------- Tema y título de ventana ----------
  // The theme is app-level (config.json); sheet.settings.theme is only kept for file compatibility.
  let systemDark = $state(true);
  const theme = $derived(resolveTheme(appConfig.theme, systemDark));
  $effect(() => {
    document.documentElement.dataset.theme = theme;
  });
  const windowTitle = $derived(`${session.sheet.title || "Sin título"}${session.dirty ? " •" : ""} — Jaiden`);
  $effect(() => {
    const t = windowTitle;
    document.title = t;
    // The native title goes over IPC: wait for a pause in typing, and the effect only re-runs
    // when the computed string changes.
    const timer = setTimeout(() => {
      try {
        getCurrentWindow().setTitle(t).catch(() => {});
      } catch {
        /* fuera de Tauri */
      }
    }, 150);
    return () => clearTimeout(timer);
  });

  // A clean sheet has nothing to recover.
  $effect(() => {
    if (!session.dirty) snapshots.drop();
  });

  /** Inicio ⇄ hoja. Going home never discards anything: the sheet stays in memory. */
  function toggleHome() {
    if (showHome) {
      if (returnable) showHome = false;
    } else {
      showHome = true;
    }
  }
  const returnable = $derived(session.dirty || session.path !== null || session.isWelcome);

  // ---------- Asistente de IA ----------
  function toggleAi() {
    aiOpen = !aiOpen;
    if (!aiOpen) requestFocus(ui.selectedId);
  }
  function openSettings(section?: "ai" | "ai-permissions") {
    settingsSection = section;
    showSettings = true;
  }
  setToolHost(createAiHost(session, () => createEngine()));

  // ---------- Atajos ----------
  const shortcutActions: Record<ShortcutAction, () => unknown> = {
    home: toggleHome,
    ai: toggleAi,
    undo: () => session.undo(),
    redo: () => session.redo(),
    new: () => files.newSheet(),
    open: () => files.open(),
    save: () => files.save(),
    saveAs: () => files.saveAs(),
    exportPdf: () => exportSheetPdf(session.sheet.title, () => theme),
    runAll: () => runs.runAll(),
  };

  function onkey(e: KeyboardEvent) {
    const hit = resolveShortcut(e, {
      home: showHome,
      blocked: files.blocked,
      modal: showSettings || showCheatsheet || showAbout,
      recovery: files.recovery.length > 0,
      textTarget: isTextTarget(e.target),
      editorHistory: editorHistoryDepths(e.target) ?? undefined,
      structuralPending: history.structuralPending,
    });
    if (!hit) return;
    e.preventDefault();
    if (hit.action) shortcutActions[hit.action]();
  }

  let updateTimer: ReturnType<typeof setTimeout> | undefined;
  onMount(() => {
    const unlistenClose = subscribe(() => getCurrentWindow().onCloseRequested((e) => files.onCloseRequested(e)));
    const unlistenMem = subscribe(() =>
      listen<MemoryUsage>("memory-usage", (e) => onMemoryUsage(e.payload.currentMb, e.payload.limitMb)),
    );

    const onScheme = (e: MediaQueryListEvent) => (systemDark = e.matches);
    try {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      systemDark = mq.matches;
      mq.addEventListener("change", onScheme);
    } catch {
      /* sin matchMedia */
    }

    // Config first (new-sheet defaults), then what to show first.
    Promise.all([loadAppConfig(), refreshAiConfig()])
      .then(async () => {
        try {
          if ((await startup(session, files, sessionId)) === "home") showHome = true;
        } finally {
          starting = false;
        }
        // Once the first screen is up, and never blocking it.
        updateTimer = setTimeout(() => updates.autoCheck(), AUTO_CHECK_DELAY_MS);
      })
      .catch(() => (starting = false));

    const saveSnapshot = () => snapshots.save();
    const snapTimer = setInterval(saveSnapshot, SNAPSHOT_INTERVAL_MS);
    const onhide = () => {
      if (document.hidden) saveSnapshot();
    };
    window.addEventListener("blur", saveSnapshot);
    document.addEventListener("visibilitychange", onhide);
    window.addEventListener("keydown", onkey, true);
    // Clicking into a cell editor after a structural step hands undo back to that editor.
    const onpointer = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest(".cm-editor, .cm-static")) history.settle();
    };
    window.addEventListener("pointerdown", onpointer, true);
    return () => {
      try {
        window.matchMedia("(prefers-color-scheme: dark)").removeEventListener("change", onScheme);
      } catch {
        /* nada */
      }
      clearInterval(snapTimer);
      clearTimeout(updateTimer);
      window.removeEventListener("blur", saveSnapshot);
      document.removeEventListener("visibilitychange", onhide);
      history.dispose();
      unlistenClose();
      unlistenMem();
      window.removeEventListener("keydown", onkey, true);
      window.removeEventListener("pointerdown", onpointer, true);
    };
  });
</script>

<div class="app">
  <TopBar
    bind:title={session.sheet.title}
    dirty={session.dirty}
    {theme}
    running={runs.anyRunning}
    progress={runs.progress}
    ontitle={() => session.editTitle()}
    onnew={() => files.newSheet()}
    onopen={() => files.open()}
    onhome={toggleHome}
    homeActive={showHome || starting}
    recent={appConfig.recentFiles}
    onopenrecent={(p, missing) => files.openPath(p, missing)}
    onclearrecent={clearRecent}
    onwelcome={() => files.welcome()}
    oncheatsheet={() => (showCheatsheet = true)}
    canUndo={history.canUndo}
    canRedo={history.canRedo}
    undoLabel={history.undoLabel}
    redoLabel={history.redoLabel}
    onundo={() => session.undo()}
    onredo={() => session.redo()}
    oncheckupdates={() => updates.check()}
    onabout={() => (showAbout = true)}
    onsave={() => files.save()}
    onsaveas={() => files.saveAs()}
    onexport={() => files.exportMarkdown()}
    onexportpdf={shortcutActions.exportPdf}
    onrunall={() => runs.runAll()}
    onstop={() => runs.stop()}
    onsettings={() => openSettings()}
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
      returnTitle={returnable ? session.sheet.title : null}
      returnDirty={session.dirty}
      onreturn={() => (showHome = false)}
      onnew={() => files.newSheet()}
      onopen={() => files.open()}
      onopenpath={(p) => files.openPath(p)}
      onwelcome={() => files.welcome()}
    />
  {:else}
  <main class="scroll" onfocusout={() => history.flush()}>
    <div class="sheet">
      <h1 class="print-title">{session.sheet.title || "Sin título"}</h1>
      {#if session.sheet.cells.length === 0}
        <Inserter always oninsert={(t) => session.insertCell(0, t)} />
      {/if}
      {#each session.sheet.cells as cell, i (cell.id)}
        {#if i > 0}<Inserter oninsert={(t) => session.insertCell(i, t)} />{/if}
        <CellView
          {cell}
          first={i === 0}
          last={i === session.sheet.cells.length - 1}
          output={runs.outputs[cell.id]}
          stale={runs.isStale(cell)}
          running={!!runs.running[cell.id]}
          slow={runs.slowId === cell.id}
          onstop={() => runs.stop()}
          execNum={runs.counters[cell.id]}
          autoRun={session.sheet.settings.autoRun}
          completions={() => engine.completions()}
          plotDefaults={session.sheet.settings}
          imaginaryUnit={session.sheet.settings.imaginaryUnit}
          onchange={(v) => session.editSource(cell, v)}
          onplot={(spec, how) => session.editPlot(cell, spec, how)}
          onrun={(m) => session.run(i, m)}
          onmove={(d) => session.moveCell(i, d)}
          canConvert={(t) => session.canConvert(cell, t)}
          onconvert={(t) => session.convertCell(cell, t)}
          onisolate={() => session.toggleIsolated(cell)}
          ondup={() => session.duplicateCell(i)}
          ondelete={() => session.deleteCell(i)}
          onnext={() => session.focusNext(i)}
        />
      {/each}
      {#if session.sheet.cells.length > 0}
        <Inserter always oninsert={(t) => session.insertCell(session.sheet.cells.length, t)} />
      {/if}
    </div>
  </main>
  {/if}
  {#if aiOpen && !showHome}
    <AiPanel
      buildContext={() => sheetContext(session)}
      oninsert={(kind, code) => insertProposedCell(session, kind, code)}
      onsettings={() => openSettings("ai")}
      onpermissions={() => openSettings("ai-permissions")}
      onreveal={(id) => revealCell(session, id)}
      onclose={toggleAi}
    />
  {/if}
  </div>
</div>

{#if showCheatsheet}
  <CheatsheetModal onclose={() => (showCheatsheet = false)} />
{/if}
{#if showAbout}
  <AboutDialog {updates} onclose={() => (showAbout = false)} />
{/if}
{#if showSettings}
  <SettingsModal
    settings={session.sheet.settings}
    section={settingsSection}
    onclose={() => (showSettings = false)}
    onchange={() => session.touch()}
    onrestart={() => files.restart()}
  />
{/if}
{#if files.recovery.length > 0}
  <RecoveryDialog
    entries={files.recovery}
    onrecover={(e) => files.recover(e)}
    ondiscard={(e) => files.discardRecovery([e])}
    ondiscardall={() => files.discardRecovery(files.recovery)}
    onclose={() => (files.recovery = [])}
  />
{/if}
{#if files.confirm}
  <ConfirmDialog title={files.confirm.title} message={files.confirm.message} onchoose={files.confirm.resolve} />
{/if}
<BusyIndicator />
<UpdateBanner {updates} dirty={session.dirty} />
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
