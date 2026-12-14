<script lang="ts">
  import type { Cell, CellOutput } from "../types";
  import type { Completion } from "../ui/editor";
  import { ui } from "../ui/state.svelte";
  import Editor from "./Editor.svelte";
  import MarkdownBody from "./MarkdownBody.svelte";
  import Outputs from "./Outputs.svelte";
  import Icon from "./Icon.svelte";

  let {
    cell,
    first,
    last,
    output,
    stale,
    running,
    execNum,
    autoRun,
    completions,
    onchange,
    onrun,
    onmove,
    ontoggle,
    ondup,
    ondelete,
    onnext,
  }: {
    cell: Cell;
    first: boolean;
    last: boolean;
    output?: CellOutput;
    stale: boolean;
    running: boolean;
    execNum?: number;
    autoRun: boolean;
    completions: () => Completion[];
    onchange: (v: string) => void;
    onrun: (mode: "stay" | "next" | "below") => void;
    onmove: (dir: -1 | 1) => void;
    ontoggle: () => void;
    ondup: () => void;
    ondelete: () => void;
    onnext: () => void;
  } = $props();

  let frame: HTMLDivElement;
  let editor = $state<ReturnType<typeof Editor>>();
  const selected = $derived(ui.selectedId === cell.id);
  const needsRun = $derived(!output || stale);

  $effect(() => {
    void ui.focusTick;
    if (ui.focusId === cell.id && cell.type === "math") editor?.focus();
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="cell {cell.type}"
  data-cell-id={cell.id}
  class:selected
  class:running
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
    <button title={cell.type === "math" ? "Convertir en texto" : "Convertir en cálculo"} aria-label="Cambiar tipo" onclick={ontoggle}><Icon name="swap" size={15} /></button>
    <button title="Duplicar" aria-label="Duplicar" onclick={ondup}><Icon name="copy" size={15} /></button>
    <button class="del" title="Eliminar" aria-label="Eliminar" onclick={ondelete}><Icon name="trash" size={15} /></button>
  </div>

  <div class="layout">
    <div class="gutter">
      {#if cell.type === "math"}
        <span class="count mono" title="Orden de ejecución">[{running ? "*" : (execNum ?? " ")}]</span>
        <button class="run" class:attn={needsRun && !running} title="Ejecutar (Ctrl+Enter)" aria-label="Ejecutar" onclick={() => onrun("stay")}>
          {#if running}<span class="spin"></span>{:else}<Icon name="play" size={13} />{/if}
        </button>
      {:else}
        <span class="kind"><Icon name="text" size={15} /></span>
      {/if}
    </div>
    <div class="content">
      {#if cell.type === "math"}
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
        {#if output}<Outputs {output} {stale} cellId={cell.id} />{/if}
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
  .cell.selected { border-color: var(--border-strong); box-shadow: var(--shadow); }
  .cell.markdown.selected { background: var(--surface); }
  .layout { display: flex; align-items: stretch; }
  .gutter { width: 58px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 0 0 3px; color: var(--muted); }
  .count { font-size: 11.5px; letter-spacing: 0.02em; }
  .mono { font-family: var(--font-mono); }
  .kind { opacity: 0.45; padding-top: 2px; display: grid; }
  .run { background: var(--surface-3); border: 0; color: var(--fg-2); width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; transition: background var(--t), color var(--t), transform var(--t); }
  .run:hover { background: var(--accent); color: var(--accent-fg); transform: scale(1.06); }
  .run.attn { color: var(--accent); }
  .content { flex: 1; min-width: 0; }
  .toolbar {
    position: absolute; top: 6px; right: 8px; z-index: 3; display: flex; gap: 1px; padding: 2px;
    background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 9px; box-shadow: var(--shadow);
    opacity: 0; transform: translateY(-2px); pointer-events: none; transition: opacity var(--t), transform var(--t);
  }
  .cell:hover .toolbar, .cell:focus-within .toolbar, .cell.selected .toolbar { opacity: 1; transform: none; pointer-events: auto; }
  .toolbar button { background: none; border: 0; color: var(--fg-2); padding: 5px; border-radius: 6px; display: grid; }
  .toolbar button:hover:not(:disabled) { background: var(--surface-3); color: var(--fg); }
  .toolbar button:disabled { opacity: 0.3; cursor: default; }
  .toolbar .del:hover:not(:disabled) { color: var(--danger); }
  .bar { position: absolute; top: 0; left: 0; right: 0; height: 2px; z-index: 4; background: linear-gradient(90deg, transparent, var(--accent), transparent); background-size: 40% 100%; background-repeat: no-repeat; animation: slide 1.1s linear infinite; }
  .running .content { animation: pulse 1.4s ease-in-out infinite; }
  .spin { width: 13px; height: 13px; border-radius: 50%; border: 2px solid var(--border-strong); border-top-color: var(--accent); animation: rot 0.7s linear infinite; }
  @keyframes slide { from { background-position: -50% 0; } to { background-position: 150% 0; } }
  @keyframes rot { to { transform: rotate(360deg); } }
  @keyframes flash { 0%, 40% { background-color: var(--accent-soft); } }
  @keyframes pulse { 50% { opacity: 0.75; } }
</style>
