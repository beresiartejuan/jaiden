<script lang="ts">
  import type { CellOutput, OutputItem } from "../types";
  import Latex from "./Latex.svelte";
  import Icon from "./Icon.svelte";
  import Plot from "./Plot.svelte";
  import Plot3D from "./Plot3D.svelte";

  let {
    output,
    stale = false,
    cellId = "",
    params,
  }: {
    output: CellOutput;
    stale?: boolean;
    cellId?: string;
    /** Plot cells: current values of the adjustable constants (see Plot / Plot3D). */
    params?: Record<string, number>;
  } = $props();

  function eq(item: Extract<OutputItem, { kind: "result" }>): string {
    const a = item.inputLatex?.trim();
    return a && a !== item.latex ? `${a} = ${item.latex}` : item.latex;
  }
  function num(v: number): string {
    return Number.isFinite(v) ? String(Number(v.toPrecision(12))) : String(v);
  }
</script>

<div class="outs" class:stale>
  {#each output.items as item, idx}
    {#if item.kind === "result"}
      <div class="row">
        <div class="main"><Latex tex={eq(item)} display /></div>
        {#if item.decimal}<span class="pill mono" title="Aproximación decimal">≈ {item.decimal}</span>{/if}
      </div>
      {#if item.note}
        <div class="note"><span class="ic"><Icon name="info" size={14} /></span><span>{item.note}</span></div>
      {/if}
    {:else if item.kind === "assign"}
      <div class="row assign"><Latex tex={item.latex} display /></div>
    {:else if item.kind === "numeric"}
      <div class="row">
        <div class="main"><Latex tex={item.latex} display /></div>
        <span class="pill mono">{num(item.value)}</span>
        <span class="err mono">± {item.errorEstimate.toExponential(1)}</span>
      </div>
    {:else if item.kind === "error"}
      <div class="error">
        <span class="ic"><Icon name="alert" size={16} /></span>
        {#if item.line > 0}<span class="ln">Línea {item.line}</span>{/if}
        <span class="msg">{item.message}</span>
      </div>
    {:else if item.kind === "plot"}
      <Plot {item} {cellId} index={idx} {params} />
    {:else if item.kind === "plot3d"}
      <Plot3D {item} {cellId} index={idx} {params} />
    {/if}
  {/each}
  <div class="dur mono">{output.durationMs < 1 ? "<1" : Math.round(output.durationMs)} ms</div>
</div>

<style>
  .outs { display: flex; flex-direction: column; gap: 8px; padding: 12px 16px 8px; border-top: 1px solid var(--border); transition: opacity 240ms var(--ease), filter 240ms var(--ease); }
  .outs.stale { opacity: 0.42; filter: saturate(0.5); }
  .row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; min-width: 0; }
  .main { min-width: 0; max-width: 100%; }
  .assign { color: var(--muted); font-size: 0.86em; }
  .pill { background: var(--accent-soft); color: var(--accent); border-radius: 999px; padding: 1px 10px; font-size: 12.5px; white-space: nowrap; }
  .err { color: var(--muted); font-size: 12px; }
  .mono { font-family: var(--font-mono); }
  .error { display: flex; gap: 8px; align-items: baseline; background: var(--danger-soft); border: 1px solid color-mix(in srgb, var(--danger) 30%, transparent); border-left: 3px solid var(--danger); color: var(--danger); border-radius: 9px; padding: 8px 12px; font-size: 13.5px; }
  .ic { display: grid; align-self: center; }
  .ln { font-weight: 650; white-space: nowrap; }
  .msg { flex: 1; min-width: 0; color: var(--fg); font-size: 13px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
  .note { display: flex; gap: 7px; align-items: flex-start; margin-top: -4px; color: var(--muted); font-size: 12.5px; line-height: 1.45; }
  .note .ic { padding-top: 1px; }
  .dur { align-self: flex-end; margin-top: -6px; font-size: 10.5px; color: var(--muted); opacity: 0; transition: opacity var(--t); }
</style>
