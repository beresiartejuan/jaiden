<script lang="ts">
  import Mark from "./Mark.svelte";
  import Icon from "./Icon.svelte";
  import Menu from "./Menu.svelte";
  import { onMount } from "svelte";
  import { displayDir, fileName } from "../paths";
  import { loadHomeDir } from "../app/tauri";
  let home = $state<string | null>(null);
  onMount(() => {
    loadHomeDir().then((h) => (home = h));
  });
  let {
    title = $bindable(),
    dirty,
    theme,
    running,
    progress = null,
    ontitle,
    onnew,
    onopen,
    onhome,
    homeActive = false,
    onsave,
    onsaveas,
    onexport,
    onexportpdf,
    onrunall,
    onstop,
    onsettings,
    ontheme,
    onai,
    aiOpen = false,
    recent = [],
    onopenrecent,
    onclearrecent,
    onwelcome,
    oncheatsheet,
    canUndo = false,
    canRedo = false,
    undoLabel = null,
    redoLabel = null,
    onundo,
    onredo,
    oncheckupdates,
    onabout,
  }: {
    title: string;
    dirty: boolean;
    theme: "dark" | "light";
    running: boolean;
    /** "Ejecutar todo" in progress: cells done / total. */
    progress?: { done: number; total: number } | null;
    ontitle: () => void;
    onnew: () => void;
    onopen: () => void;
    /** Toggles the home screen (Inicio). */
    onhome: () => void;
    homeActive?: boolean;
    onsave: () => void;
    onsaveas: () => void;
    onexport: () => void;
    onexportpdf: () => void;
    onrunall: () => void;
    /** Stop the computation in progress (shown instead of "Ejecutar todo" while running). */
    onstop?: () => void;
    onsettings: () => void;
    ontheme: () => void;
    onai: () => void;
    aiOpen?: boolean;
    recent?: string[];
    onopenrecent: (path: string, missing: boolean) => void;
    onclearrecent: () => void;
    onwelcome: () => void;
    oncheatsheet: () => void;
    canUndo?: boolean;
    canRedo?: boolean;
    /** What undo/redo would act on ("eliminar celda"), for the tooltip. */
    undoLabel?: string | null;
    redoLabel?: string | null;
    onundo: () => void;
    onredo: () => void;
    /** Más → Buscar actualizaciones. */
    oncheckupdates: () => void;
    /** Más → Acerca de Jaiden. */
    onabout: () => void;
  } = $props();

  let width = $state(1200);
  /** Below this width undo/redo move from the bar into the "Más" menu. */
  const narrow = $derived(width < 720);

  // Swap "Ejecutar todo" for "Detener" only if the run lasts a moment (no flicker on quick runs).
  let showStop = $state(false);
  $effect(() => {
    if (!running) {
      showStop = false;
      return;
    }
    const t = setTimeout(() => (showStop = true), 300);
    return () => clearTimeout(t);
  });
  const undoTitle = $derived(canUndo ? `Deshacer: ${undoLabel} (Ctrl+Z)` : "Deshacer (Ctrl+Z)");
  const redoTitle = $derived(canRedo ? `Rehacer: ${redoLabel} (Ctrl+Shift+Z)` : "Rehacer (Ctrl+Shift+Z)");
</script>

<svelte:window bind:innerWidth={width} />

<header class="bar">
  <div class="left">
    <button class="ib home" class:on={homeActive} title="Inicio (Ctrl+Shift+H)" aria-label="Inicio" aria-pressed={homeActive} onclick={onhome}><Icon name="home" /></button>
    {#if homeActive}
      <span class="brand"><Mark size={20} />Jaiden</span>
    {:else}
      <input
        class="title"
        bind:value={title}
        oninput={ontitle}
        placeholder="Sin título"
        spellcheck="false"
        aria-label="Título de la hoja"
        title={title || "Sin título"}
        onkeydown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
      />
      <span class="dot" class:on={dirty} title="Cambios sin guardar" aria-label={dirty ? "Cambios sin guardar" : undefined} role={dirty ? "img" : undefined}></span>
    {/if}
  </div>

  <div class="actions">
    <Menu label="Archivo" title="Archivo: nueva, abrir, guardar, exportar" triggerClass="ib file">
      {#snippet trigger()}<Icon name="folder" /><span class="flabel">Archivo</span><Icon name="down" size={12} />{/snippet}
      {#snippet children(close)}
        <button class="menu-item" role="menuitem" onclick={() => { close(); onnew(); }}><Icon name="new" size={16} /><span class="lbl">Nueva hoja</span><span class="key">Ctrl+N</span></button>
        <button class="menu-item" role="menuitem" onclick={() => { close(); onopen(); }}><Icon name="open" size={16} /><span class="lbl">Abrir…</span><span class="key">Ctrl+O</span></button>
        {#if recent.length}
          <div class="menu-sep"></div>
          <div class="menu-label">Recientes</div>
          {#each recent.slice(0, 6) as p (p)}
            <button class="menu-item recent" role="menuitem" title={p} onclick={() => { close(); onopenrecent(p, false); }}>
              <span class="lbl"><span class="nm">{fileName(p)}</span><small>{displayDir(p, home)}</small></span>
            </button>
          {/each}
          <button class="menu-item subtle" role="menuitem" onclick={() => { close(); onclearrecent(); }}><span class="lbl">Limpiar lista de recientes</span></button>
        {/if}
        <div class="menu-sep"></div>
        <button class="menu-item" role="menuitem" disabled={homeActive} onclick={() => { close(); onsave(); }}><Icon name="save" size={16} /><span class="lbl">Guardar</span><span class="key">Ctrl+S</span></button>
        <button class="menu-item" role="menuitem" disabled={homeActive} onclick={() => { close(); onsaveas(); }}><Icon name="saveas" size={16} /><span class="lbl">Guardar como…</span><span class="key">Ctrl+Shift+S</span></button>
        <div class="menu-sep"></div>
        <button class="menu-item" role="menuitem" disabled={homeActive} onclick={() => { close(); onexportpdf(); }}><Icon name="pdf" size={16} /><span class="lbl">Exportar PDF…</span><span class="key">Ctrl+P</span></button>
        <button class="menu-item" role="menuitem" disabled={homeActive} onclick={() => { close(); onexport(); }}><Icon name="export" size={16} /><span class="lbl">Exportar Markdown…</span></button>
      {/snippet}
    </Menu>

    {#if !homeActive}
      <button class="ib" title="Guardar (Ctrl+S)" aria-label="Guardar" onclick={onsave}><Icon name="save" /></button>
      {#if !narrow}
        <span class="sep"></span>
        <button class="ib" title={undoTitle} aria-label="Deshacer" disabled={!canUndo} onclick={onundo}><Icon name="undo" /></button>
        <button class="ib" title={redoTitle} aria-label="Rehacer" disabled={!canRedo} onclick={onredo}><Icon name="redo" /></button>
      {/if}
      <span class="sep"></span>
      {#if showStop && onstop}
        <button class="run stop" title="Detener el cálculo" aria-label="Detener el cálculo" onclick={onstop}>
          <span class="spinner"></span><span class="rlabel">Detener</span>
          {#if progress}<span class="count" aria-label="{progress.done} de {progress.total} celdas">{progress.done}/{progress.total}</span>{/if}
        </button>
      {:else}
        <button class="run" title="Ejecutar todo (Ctrl+Shift+Enter)" aria-label="Ejecutar todo" onclick={onrunall} disabled={running}>
          <Icon name="playall" size={16} /><span class="rlabel">Ejecutar todo</span>
        </button>
      {/if}
      <button class="ib" class:on={aiOpen} title="Asistente (Ctrl+Shift+A)" aria-label="Asistente" aria-pressed={aiOpen} onclick={onai}><Icon name="sparkle" /></button>
    {/if}

    <Menu label="Más opciones" title="Ajustes, tema y ayuda" align="right" triggerClass="ib">
      {#snippet trigger()}<Icon name="more" />{/snippet}
      {#snippet children(close)}
        {#if narrow && !homeActive}
          <button class="menu-item" role="menuitem" disabled={!canUndo} onclick={() => { close(); onundo(); }}><Icon name="undo" size={16} /><span class="lbl">Deshacer</span><span class="key">Ctrl+Z</span></button>
          <button class="menu-item" role="menuitem" disabled={!canRedo} onclick={() => { close(); onredo(); }}><Icon name="redo" size={16} /><span class="lbl">Rehacer</span><span class="key">Ctrl+Shift+Z</span></button>
          <div class="menu-sep"></div>
        {/if}
        <button class="menu-item" role="menuitem" onclick={() => { close(); onsettings(); }}><Icon name="settings" size={16} /><span class="lbl">Ajustes…</span></button>
        <button class="menu-item" role="menuitem" onclick={() => { close(); ontheme(); }}><Icon name={theme === "dark" ? "sun" : "moon"} size={16} /><span class="lbl">{theme === "dark" ? "Tema claro" : "Tema oscuro"}</span></button>
        <div class="menu-sep"></div>
        <div class="menu-label">Ayuda</div>
        <button class="menu-item" role="menuitem" onclick={() => { close(); oncheatsheet(); }}><Icon name="calc" size={16} /><span class="lbl">Chuleta de funciones</span></button>
        <button class="menu-item" role="menuitem" onclick={() => { close(); onwelcome(); }}><Icon name="help" size={16} /><span class="lbl">Hoja de bienvenida</span></button>
        <div class="menu-sep"></div>
        <button class="menu-item" role="menuitem" onclick={() => { close(); oncheckupdates(); }}><Icon name="update" size={16} /><span class="lbl">Buscar actualizaciones</span></button>
        <button class="menu-item" role="menuitem" onclick={() => { close(); onabout(); }}><Icon name="info" size={16} /><span class="lbl">Acerca de Jaiden</span></button>
      {/snippet}
    </Menu>
  </div>
</header>

<style>
  .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: var(--bar-h); padding: 0 10px 0 12px; flex: none; background: var(--bg-bar); backdrop-filter: blur(12px); border-bottom: 1px solid var(--border); z-index: 10; }
  .left { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1; }
  .brand { display: inline-flex; align-items: center; gap: 8px; padding: 0 6px; font-weight: 650; font-size: 15px; letter-spacing: -0.01em; color: var(--fg); }
  .title { background: transparent; border: 1px solid transparent; border-radius: var(--r-md); padding: 5px 8px; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; min-width: 0; flex: 0 1 auto; width: clamp(120px, 34vw, 420px); text-overflow: ellipsis; transition: background var(--t), border-color var(--t); }
  .title:hover { background: var(--surface); }
  .title:focus { outline: none; background: var(--surface); border-color: var(--accent); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); opacity: 0; transform: scale(0.4); transition: opacity var(--t), transform var(--t); flex: none; }
  .dot.on { opacity: 1; transform: none; }
  .actions { display: flex; align-items: center; gap: 2px; flex: none; }
  .sep { width: 1px; height: 20px; background: var(--border-strong); margin: 0 6px; }
  .actions :global(.ib), .ib { background: none; border: 0; color: var(--fg-2); height: 34px; min-width: 34px; padding: 0 8px; border-radius: var(--r-md); display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-size: 13.5px; font-weight: 550; transition: background var(--t), color var(--t); }
  .actions :global(.ib:hover:not(:disabled)), .ib:hover:not(:disabled) { background: var(--surface-3); color: var(--fg); }
  .actions :global(.ib.on), .ib.on { background: var(--accent-soft); color: var(--accent); }
  .ib:disabled { opacity: 0.35; cursor: default; }
  .ib.home { flex: none; }
  .actions :global(.file) { padding: 0 8px 0 9px; }
  .actions :global(.file svg:last-child) { opacity: 0.6; margin-left: -2px; }
  .run { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 14px; margin-right: 4px; border: 0; border-radius: var(--r-md); background: var(--accent); color: var(--accent-fg); font-weight: 600; font-size: 13.5px; transition: background var(--t); }
  .run:hover:not(:disabled) { background: var(--accent-strong); }
  .run:disabled { opacity: 0.6; cursor: progress; }
  .run.stop { background: var(--danger); color: #fff; }
  .run.stop:hover { filter: brightness(1.06); background: var(--danger); }
  .count { font-variant-numeric: tabular-nums; font-size: 12.5px; padding: 1px 7px; border-radius: 999px; background: rgba(0, 0, 0, 0.18); }
  .recent .lbl { display: flex; flex-direction: column; line-height: 1.3; padding: 4px 0 4px 26px; }
  .recent .nm, .recent small { overflow: hidden; text-overflow: ellipsis; }
  .recent small { color: var(--muted); font-size: 11.5px; }
  .subtle .lbl { color: var(--muted); font-size: 12.5px; padding-left: 26px; }
  @media (max-width: 1100px) { .flabel { display: none; } }
  @media (max-width: 900px) { .rlabel { display: none; } .run { padding: 0 10px; } }
  @media (max-width: 480px) { .sep { margin: 0 2px; } }
</style>
