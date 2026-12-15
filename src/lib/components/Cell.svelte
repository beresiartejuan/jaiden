<script lang="ts">
  import { isKnownCellType, type Cell, type CellOutput, type CellType, type PlotSpec } from "../types";
  import type { RangeDefaults } from "../sheet/plotSpec";
  import type { Completion } from "../ui/editor";
  import { ui } from "../ui/state.svelte";
  import Editor from "./Editor.svelte";
  import MarkdownBody from "./MarkdownBody.svelte";
  import Outputs from "./Outputs.svelte";
  import PlotCell from "./PlotCell.svelte";
  import Icon from "./Icon.svelte";
  import Menu from "./Menu.svelte";

  let {
    cell,
    first,
    last,
    output,
    stale,
    running,
    slow = false,
    execNum,
    autoRun,
    completions,
    plotDefaults,
    imaginaryUnit = "i",
    onchange,
    onplot,
    onrun,
    onmove,
    canConvert,
    onconvert,
    onisolate,
    ondup,
    ondelete,
    onnext,
    onstop,
  }: {
    cell: Cell;
    first: boolean;
    last: boolean;
    output?: CellOutput;
    stale: boolean;
    running: boolean;
    /** The computation has been running for a while: offer to stop it. */
    slow?: boolean;
    execNum?: number;
    autoRun: boolean;
    completions: () => Completion[];
    /** Range used by plot cells whose bounds are empty (the sheet's settings). */
    plotDefaults: RangeDefaults;
    imaginaryUnit?: string;
    onchange: (v: string) => void;
    /** Plot cells: an edit of the form. */
    onplot: (spec: PlotSpec, how: { text: string } | { step: string }) => void;
    onrun: (mode: "stay" | "next" | "below") => void;
    onmove: (dir: -1 | 1) => void;
    /** Whether the cell can become a cell of type `to`. */
    canConvert: (to: CellType) => boolean;
    onconvert: (to: CellType) => void;
    /** Toggle the isolated state (blank context, shares nothing with the other cells). */
    onisolate: () => void;
    ondup: () => void;
    ondelete: () => void;
    onnext: () => void;
    /** Stop the computation in progress (and everything queued). */
    onstop?: () => void;
  } = $props();

  let frame: HTMLDivElement;
  let editor = $state<ReturnType<typeof Editor>>();
  let plotView = $state<ReturnType<typeof PlotCell>>();
  /** Plot cell whose form could be read (otherwise it is shown read-only, like an unknown type). */
  const plotCell = $derived(cell.type === "plot" && cell.plot ? (cell as Cell & { plot: PlotSpec }) : null);
  const runnable = $derived(cell.type === "math" || !!plotCell);
  const known = $derived(isKnownCellType(cell.type) && (cell.type !== "plot" || !!cell.plot));
  const selected = $derived(ui.selectedId === cell.id);
  const needsRun = $derived(!output || stale);

  const CONVERSIONS: [CellType, string][] = [
    ["math", "Convertir en cálculo"],
    ["markdown", "Convertir en texto"],
    ["plot", "Convertir en gráfico"],
  ];

  $effect(() => {
    void ui.focusTick;
    if (ui.focusId !== cell.id) return;
    if (cell.type === "math") editor?.focus();
    else if (plotCell) plotView?.focus();
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="cell {known ? cell.type : 'unknown'}"
  data-cell-id={cell.id}
  class:selected
  class:running
  class:isolated={cell.type === "math" && !!cell.isolated}
  class:flash={ui.flashId === cell.id}
  bind:this={frame}
  tabindex="-1"
  onfocusin={() => (ui.selectedId = cell.id)}
  onmousedown={() => (ui.selectedId = cell.id)}
>
  {#if running}<div class="bar"></div>{/if}

  <div class="toolbar">
    <button title="Subir" aria-label="Subir" disabled={first} onclick={() => onmove(-1)}><Icon name="up" size={15} /></button>
    <button title="Bajar" aria-label="Bajar" disabled={last} onclick={() => onmove(1)}><Icon name="down" size={15} /></button>
    <Menu label="Acciones de la celda" title="Más acciones" align="right">
      {#snippet trigger()}<Icon name="dots" size={15} />{/snippet}
      {#snippet children(close)}
        {#each CONVERSIONS as [to, text]}
          {#if canConvert(to)}
            <button class="menu-item" role="menuitem" onclick={() => { close(); onconvert(to); }}>
              <Icon name={to === "plot" ? "chart" : "swap"} size={16} /><span class="lbl">{text}</span>
            </button>
          {/if}
        {/each}
        {#if cell.type === "math"}
          <button class="menu-item" role="menuitem" title="Una celda aislada no ve ni modifica las variables de las demás" onclick={() => { close(); onisolate(); }}>
            <Icon name="isolate" size={16} /><span class="lbl">{cell.isolated ? "Dejar de aislar" : "Aislar celda"}</span>
          </button>
        {/if}
        <button class="menu-item" role="menuitem" onclick={() => { close(); ondup(); }}><Icon name="copy" size={16} /><span class="lbl">Duplicar</span></button>
        <div class="menu-sep"></div>
        <button class="menu-item danger" role="menuitem" onclick={() => { close(); ondelete(); }}><Icon name="trash" size={16} /><span class="lbl">Eliminar</span></button>
      {/snippet}
    </Menu>
  </div>

  <div class="layout">
    <div class="gutter">
      {#if runnable}
        <span class="count mono" title="Orden de ejecución">[{running ? "*" : (execNum ?? " ")}]</span>
        {#if running}
          <button class="run stop" title="Detener" aria-label="Detener" onclick={() => onstop?.()}>
            <span class="spin"></span><span class="stopic"><Icon name="stop" size={14} /></span>
          </button>
        {:else}
          <button class="run" class:attn={needsRun} title="Ejecutar (Ctrl+Enter)" aria-label="Ejecutar" onclick={() => onrun("stay")}>
            <Icon name="play" size={13} />
          </button>
        {/if}
      {:else if known}
        <span class="kind"><Icon name="text" size={15} /></span>
      {/if}
      {#if plotCell}<span class="kind plotkind" title="Celda de gráfico"><Icon name="chart" size={15} /></span>{/if}
    </div>
    <div class="content">
      {#if cell.type === "math"}
        {#if cell.isolated}
          <div class="iso-badge" title="Esta celda no ve ni modifica las variables de las demás"><Icon name="isolate" size={12} />Aislada</div>
        {/if}
        <pre class="print-src mono">{cell.source}</pre>
        <Editor
          bind:this={editor}
          lang="math"
          value={cell.source}
          placeholder="f(x) = x^2 + 1    ·    diff(f(x), x)"
          {completions}
          {onchange}
          onshiftenter={() => onrun("next")}
          onctrlenter={() => onrun("stay")}
          onaltenter={() => onrun("below")}
          onescape={() => frame.focus()}
          onblur={() => {
            if (autoRun && needsRun && cell.source.trim()) onrun("stay");
          }}
        />
        {#if running && slow}
          <div class="slow" role="status">
            <span>Este cálculo está tardando…</span>
            <button onclick={() => onstop?.()}><Icon name="stop" size={13} />Detener</button>
          </div>
        {/if}
        {#if output && output.items.length > 0}<Outputs {output} {stale} cellId={cell.id} />{/if}
      {:else if plotCell}
        <PlotCell
          bind:this={plotView}
          cell={plotCell}
          {output}
          {stale}
          defaults={plotDefaults}
          {imaginaryUnit}
          {completions}
          onedit={onplot}
          {onrun}
          onescape={() => frame.focus()}
        />
        {#if running && slow}
          <div class="slow" role="status">
            <span>Este cálculo está tardando…</span>
            <button onclick={() => onstop?.()}><Icon name="stop" size={13} />Detener</button>
          </div>
        {/if}
      {:else if !known}
        <div class="unsupported" role="note">
          {#if cell.type === "plot"}
            <p>No se pudo leer esta celda de gráfico; se conserva tal cual</p>
          {:else}
            <p>Celda de tipo «{cell.type}» no soportada por esta versión</p>
          {/if}
          <pre class="mono">{cell.source}</pre>
        </div>
      {:else}
        <MarkdownBody id={cell.id} source={cell.source} {onchange} onnext={() => { if (last) onrun("below"); else onnext(); }} />
      {/if}
    </div>
  </div>
</div>

<style>
  .cell {
    position: relative; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
    transition: border-color var(--t), box-shadow var(--t), background-color 240ms var(--ease); outline: none; overflow: hidden;
    /* Off-screen cells skip style/layout/paint; the remembered size (`auto`) keeps the scrollbar stable. */
    content-visibility: auto; contain-intrinsic-size: auto 140px;
  }
  .cell.markdown { contain-intrinsic-size: auto 70px; }
  @media print { .cell { content-visibility: visible; } }
  .cell.flash { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft), var(--shadow); animation: flash 1.8s var(--ease); }
  .cell.markdown { background: transparent; border-color: transparent; }
  .cell:hover { border-color: var(--border-strong); }
  .cell.markdown:hover { background: var(--surface); }
  .cell::before {
    content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--accent);
    opacity: 0; transition: opacity var(--t); z-index: 2;
  }
  .cell.selected::before { opacity: 1; }
  .cell.isolated { border-left: 3px dashed var(--accent); }
  .iso-badge { display: inline-flex; align-items: center; gap: 5px; margin: 8px 0 0 16px; padding: 1px 8px; border-radius: 999px; font-size: 11.5px; color: var(--muted); border: 1px dashed var(--border-strong); }
  .cell.selected { border-color: var(--border-strong); box-shadow: var(--shadow); }
  .cell.markdown.selected { background: var(--surface); }
  .layout { display: flex; align-items: stretch; }
  .gutter { width: 50px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 11px 0 0 3px; color: var(--muted); }
  @media (max-width: 640px) { .gutter { width: 40px; } }
  .count { font-size: 11.5px; letter-spacing: 0.02em; }
  .cell.unknown { border-style: dashed; }
  .unsupported { padding: 12px 16px; color: var(--muted); font-size: 13px; }
  .unsupported p { margin: 0 0 6px; font-style: italic; }
  .unsupported pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12.5px; opacity: 0.85; }
  .mono { font-family: var(--font-mono); }
  .kind { opacity: 0; padding-top: 2px; display: grid; transition: opacity var(--t); }
  .cell:hover .kind, .cell.selected .kind { opacity: 0.45; }
  .cell:hover :global(.dur), .cell.selected :global(.dur) { opacity: 0.8; }
  .run { background: var(--surface-3); border: 0; color: var(--fg-2); width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; transition: background var(--t), color var(--t), transform var(--t); }
  .run:hover { background: var(--accent); color: var(--accent-fg); transform: scale(1.06); }
  .run.attn { color: var(--accent); }
  .run.stop .stopic { display: none; }
  .run.stop:hover { background: var(--danger); color: #fff; }
  .run.stop:hover .spin { display: none; }
  .run.stop:hover .stopic { display: grid; }
  .slow { display: flex; align-items: center; gap: 10px; margin: 0 16px 10px; padding: 6px 6px 6px 12px; border-radius: 9px; background: var(--surface-2); border: 1px solid var(--border-strong); color: var(--fg-2); font-size: 13px; }
  .slow span { flex: 1; }
  .slow button { display: inline-flex; align-items: center; gap: 6px; background: var(--surface-3); border: 0; color: var(--fg); border-radius: 7px; padding: 4px 10px; font-size: 12.5px; font-weight: 600; }
  .slow button:hover { background: var(--danger); color: #fff; }
  .content { flex: 1; min-width: 0; }
  .toolbar {
    position: absolute; top: 6px; right: 8px; z-index: 3; display: flex; gap: 1px; padding: 2px;
    background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 9px; box-shadow: var(--shadow);
    opacity: 0; transform: translateY(-2px); pointer-events: none; transition: opacity var(--t), transform var(--t);
  }
  .cell:hover .toolbar, .cell:focus-within .toolbar, .cell.selected .toolbar { opacity: 1; transform: none; pointer-events: auto; }
  .toolbar :global(button) { background: none; border: 0; color: var(--fg-2); padding: 5px; border-radius: 6px; display: grid; }
  .toolbar :global(button:hover:not(:disabled)), .toolbar :global(button.on) { background: var(--surface-3); color: var(--fg); }
  .toolbar button:disabled { opacity: 0.3; cursor: default; }
  .bar { position: absolute; top: 0; left: 0; right: 0; height: 2px; z-index: 4; background: linear-gradient(90deg, transparent, var(--accent), transparent); background-size: 40% 100%; background-repeat: no-repeat; animation: slide 1.1s linear infinite; }
  .running .content { animation: pulse 1.4s ease-in-out infinite; }
  .spin { width: 13px; height: 13px; border-radius: 50%; border: 2px solid var(--border-strong); border-top-color: var(--accent); animation: rot 0.7s linear infinite; }
  .run.stop { color: var(--accent); }
  @keyframes slide { from { background-position: -50% 0; } to { background-position: 150% 0; } }
  @keyframes rot { to { transform: rotate(360deg); } }
  @keyframes flash { 0%, 40% { background-color: var(--accent-soft); } }
  @keyframes pulse { 50% { opacity: 0.75; } }
</style>
