<script lang="ts">
  // Body of a plot cell ("Gráfico"): a compact form (functions, variables, ranges) and the chart.
  // The form edits `cell.plot` through `onedit`; its command (`cell.source`) runs in the engine like a
  // math cell, and the chart updates by itself shortly after each valid change.
  import { tick, untrack } from "svelte";
  import type { Cell, CellOutput, PlotSpec } from "../types";
  import type { Completion } from "../ui/editor";
  import { ui } from "../ui/state.svelte";
  import {
    cloneSpec,
    decoratePlotOutput,
    describeSpec,
    hasErrors,
    paletteColor,
    plottedFunctions,
    rowsForEngineError,
    validateSpec,
    type RangeDefaults,
  } from "../sheet/plotSpec";
  import Editor from "./Editor.svelte";
  import Outputs from "./Outputs.svelte";
  import Icon from "./Icon.svelte";
  import { GRADIENT } from "../ui/plot3d";
  import { currentTheme } from "../ui/plotExport";

  /** Pause after the last change before the chart is redrawn. */
  const PREVIEW_MS = 450;

  let {
    cell,
    output,
    stale,
    defaults,
    imaginaryUnit,
    completions,
    onedit,
    onrun,
    onescape,
  }: {
    cell: Cell & { plot: PlotSpec };
    output?: CellOutput;
    stale: boolean;
    defaults: RangeDefaults;
    imaginaryUnit: string;
    completions: () => Completion[];
    onedit: (spec: PlotSpec, how: { text: string } | { step: string }) => void;
    onrun: (mode: "stay" | "next" | "below") => void;
    onescape: () => void;
  } = $props();

  const spec = $derived(cell.plot);
  const uid = $derived(`pc-${cell.id}`);
  const errors = $derived(validateSpec(spec, defaults, imaginaryUnit));
  const invalid = $derived(hasErrors(errors));
  const empty = $derived(plottedFunctions(spec).length === 0);

  /** Controls shown (collapsed by default when the sheet opens; always shown while there is nothing to draw). */
  let editing = $state(false);
  const showForm = $derived((editing || empty) && !ui.printing);

  let editors: ReturnType<typeof Editor>[] = $state([]);

  /** Position of row `i` among the drawn series (empty rows are not drawn), for its default colour. */
  const seriesIndex = (i: number) => spec.functions.slice(0, i).filter((f) => f.expr.trim() !== "").length;

  /** Focus requests (new cell, conversion, Ctrl+Enter "below"): open the form and focus the first function. */
  export async function focus() {
    editing = true;
    await tick();
    editors[0]?.focus();
  }

  // ---------- edits ----------

  function edit(mut: (s: PlotSpec) => void, how: { text: string } | { step: string }) {
    const next = cloneSpec(spec);
    mut(next);
    onedit(next, how);
  }

  function setBound(axis: "x" | "y", key: "min" | "max", v: string) {
    edit((s) => {
      if (v.trim() === "") delete s[axis][key];
      else s[axis][key] = v;
    }, { text: `${axis}${key}` });
  }

  function addFunction() {
    edit((s) => s.functions.push({ expr: "" }), { step: "añadir función" });
    void tick().then(() => editors[spec.functions.length - 1]?.focus());
  }

  function removeFunction(i: number) {
    edit((s) => {
      s.functions.splice(i, 1);
      if (s.functions.length === 0) s.functions.push({ expr: "" });
    }, { step: "quitar función" });
  }

  function setMode(mode: "2d" | "3d") {
    if (spec.mode === mode) return;
    edit((s) => (s.mode = mode), { step: mode === "3d" ? "cambiar a gráfico 3D" : "cambiar a gráfico 2D" });
  }

  function setYAuto(auto: boolean) {
    edit((s) => {
      if (auto) delete s.yRange;
      else s.yRange = { min: String(defaults.plotXMin), max: String(defaults.plotXMax) };
    }, { step: auto ? "eje Y automático" : "eje Y manual" });
  }

  // ---------- live preview ----------

  // Redraw shortly after the command changes (typing, undo/redo, the assistant), if the form is valid.
  // Colours and labels do not change the command: they are applied to the chart directly.
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastSource: string | undefined;
  $effect(() => {
    const src = cell.source;
    const prev = lastSource;
    lastSource = src;
    if (prev === undefined || prev === src) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!untrack(() => invalid) && untrack(() => cell.source) === src && src.trim()) onrun("stay");
    }, PREVIEW_MS);
  });
  $effect(() => () => clearTimeout(timer));

  // ---------- output ----------

  /** What the chart depends on besides the engine output (so typing a function does not rebuild it). */
  const decoKey = $derived(
    JSON.stringify([spec.mode, plottedFunctions(spec).map(({ f }) => [f.color, f.label]), spec.mode === "2d" ? spec.yRange : null]),
  );
  const shown = $derived.by(() => {
    void decoKey;
    const out = output;
    return out ? untrack(() => decoratePlotOutput(out, spec)) : undefined;
  });
  /** Function rows an engine error points at (e.g. a variable without a value). */
  const flagged = $derived.by(() => {
    const rows = new Set<number>();
    if (!output || stale) return rows;
    for (const it of output.items) if (it.kind === "error") for (const r of rowsForEngineError(it.message, spec)) rows.add(r);
    return rows;
  });

  const keys = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      onrun("stay");
    } else if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      onrun("next");
    } else if (e.key === "Enter" && e.altKey) {
      e.preventDefault();
      onrun("below");
    } else if (e.key === "Enter") {
      e.preventDefault();
      onrun("stay");
    } else if (e.key === "Escape") {
      onescape();
    }
  };
</script>

{#snippet field(id: string, label: string, value: string, placeholder: string, error: string | undefined, oninput: (v: string) => void, cls = "")}
  <span class="field {cls}">
    <label for={id}>{label}</label>
    <input
      {id}
      class="mono"
      {value}
      {placeholder}
      spellcheck="false"
      autocomplete="off"
      aria-invalid={!!error}
      aria-describedby={error ? `${id}-err` : undefined}
      oninput={(e) => oninput(e.currentTarget.value)}
      onkeydown={keys}
    />
    {#if error}<span class="err" id="{id}-err">{error}</span>{/if}
  </span>
{/snippet}

<div class="pc">
  {#if showForm}
    <div class="form no-print" role="group" aria-label="Controles del gráfico">
      <div class="top">
        <div class="seg" role="group" aria-label="Tipo de gráfico">
          <button type="button" class:on={spec.mode === "2d"} aria-pressed={spec.mode === "2d"} onclick={() => setMode("2d")}>2D</button>
          <button type="button" class:on={spec.mode === "3d"} aria-pressed={spec.mode === "3d"} onclick={() => setMode("3d")}>3D</button>
        </div>
        <span class="hint">{spec.mode === "3d" ? "Superficies z = f(x, y)" : "Funciones y = f(x)"}</span>
        {#if !empty}
          <button type="button" class="link" onclick={() => (editing = false)} aria-expanded="true" aria-controls="{uid}-form">Ocultar controles</button>
        {/if}
      </div>

      <div id="{uid}-form">
        <div class="fns">
          {#each spec.functions as f, i (i)}
            <!-- An empty cell just shows its placeholder: "write a function" would be noise. -->
            {@const err = empty ? undefined : errors.functions[i]}
            {@const color = f.color ?? paletteColor(seriesIndex(i))}
            {@const byHeight = spec.mode === "3d" && !f.color && plottedFunctions(spec).length <= 1}
            <div class="fn" class:bad={!!err || flagged.has(i)}>
              <label
                class="swatch"
                style="--c:{byHeight ? `linear-gradient(135deg, ${GRADIENT[currentTheme()].join(', ')})` : color}"
                title={byHeight ? "Coloreada por altura; elige un color para usar uno fijo" : `Color de la función ${i + 1}`}
              >
                <input
                  type="color"
                  value={color}
                  aria-label="Color de la función {i + 1}"
                  oninput={(e) => {
                    const v = e.currentTarget.value;
                    edit((s) => (s.functions[i].color = v), { text: `color${i}` });
                  }}
                />
              </label>
              <div class="expr" title="Función {i + 1}">
                <Editor
                  bind:this={editors[i]}
                  lang="math"
                  singleLine
                  label="Función {i + 1}"
                  value={f.expr}
                  placeholder={spec.mode === "3d" ? "sin(x)*cos(y)" : i === 0 ? "sin(x)" : "f(x)"}
                  {completions}
                  onchange={(v) => edit((s) => (s.functions[i].expr = v), { text: `f${i}` })}
                  onctrlenter={() => onrun("stay")}
                  onshiftenter={() => onrun("next")}
                  onaltenter={() => onrun("below")}
                  onenter={() => onrun("stay")}
                  onescape={onescape}
                />
              </div>
              <input
                class="lbl"
                value={f.label ?? ""}
                placeholder="Leyenda (opcional)"
                aria-label="Leyenda de la función {i + 1}"
                spellcheck="false"
                oninput={(e) => {
                  const v = e.currentTarget.value;
                  edit((s) => {
                    if (v === "") delete s.functions[i].label;
                    else s.functions[i].label = v;
                  }, { text: `label${i}` });
                }}
                onkeydown={keys}
              />
              <button
                type="button"
                class="icon"
                title="Quitar la función {i + 1}"
                aria-label="Quitar la función {i + 1}"
                disabled={spec.functions.length === 1 && f.expr === "" && !f.label && !f.color}
                onclick={() => removeFunction(i)}
              ><Icon name="x" size={14} /></button>
              {#if err}<span class="err row-err" role="alert">{err}</span>{/if}
            </div>
          {/each}
          <button type="button" class="add" onclick={addFunction}><Icon name="plus" size={13} /> Añadir función</button>
        </div>

        <div class="axes">
          <div class="axis">
            {@render field(`${uid}-xv`, "Variable", spec.x.var, "x", errors.xVar, (v) => edit((s) => (s.x.var = v.trim()), { text: "xvar" }), "var")}
            {@render field(`${uid}-x0`, "desde", spec.x.min ?? "", String(defaults.plotXMin), errors.xMin, (v) => setBound("x", "min", v))}
            {@render field(`${uid}-x1`, "hasta", spec.x.max ?? "", String(defaults.plotXMax), errors.xMax, (v) => setBound("x", "max", v))}
          </div>
          {#if spec.mode === "3d"}
            <div class="axis">
              {@render field(`${uid}-yv`, "Variable", spec.y.var, "y", errors.yVar, (v) => edit((s) => (s.y.var = v.trim()), { text: "yvar" }), "var")}
              {@render field(`${uid}-y0`, "desde", spec.y.min ?? "", String(defaults.plotXMin), errors.yMin, (v) => setBound("y", "min", v))}
              {@render field(`${uid}-y1`, "hasta", spec.y.max ?? "", String(defaults.plotXMax), errors.yMax, (v) => setBound("y", "max", v))}
            </div>
          {:else}
            <div class="axis yr">
              <label class="check">
                <input type="checkbox" checked={!spec.yRange} onchange={(e) => setYAuto(e.currentTarget.checked)} />
                Eje Y automático
              </label>
              {#if spec.yRange}
                {@render field(`${uid}-r0`, "mín.", spec.yRange.min, "", errors.yRangeMin, (v) => edit((s) => (s.yRange!.min = v), { text: "yrmin" }))}
                {@render field(`${uid}-r1`, "máx.", spec.yRange.max, "", errors.yRangeMax, (v) => edit((s) => (s.yRange!.max = v), { text: "yrmax" }))}
              {/if}
            </div>
          {/if}
        </div>
        <p class="note">Los rangos aceptan números, <code>pi</code> y expresiones como <code>-2*pi</code> o variables definidas más arriba. Vacíos usan el rango de la hoja.</p>
      </div>
    </div>
  {:else if !ui.printing}
    <div class="summary no-print">
      <button type="button" class="sum" onclick={() => focus()} aria-expanded="false" title="Editar el gráfico">
        <span class="badge">{spec.mode === "3d" ? "3D" : "2D"}</span>
        <span class="desc mono">{describeSpec(spec, defaults)}</span>
      </button>
      <button type="button" class="link" onclick={() => focus()}>Editar</button>
    </div>
  {/if}

  {#if shown && shown.items.length > 0}
    <Outputs output={shown} stale={stale && invalid} cellId={cell.id} />
  {/if}
</div>

<style>
  .pc { min-width: 0; }
  .form { padding: 10px 14px 10px 4px; display: flex; flex-direction: column; gap: 10px; }
  /* Right padding: the cell's floating toolbar (move / more actions) sits over the top-right corner. */
  .top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-right: 96px; }
  .seg { display: inline-flex; background: var(--surface-3); border-radius: var(--r-sm); padding: 2px; }
  .seg button { background: none; border: 0; color: var(--fg-2); font-size: 12px; font-weight: 600; padding: 3px 11px; border-radius: 5px; }
  .seg button.on { background: var(--surface); color: var(--fg); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.15); }
  .hint { font-size: 12px; color: var(--muted); }
  .link { background: none; border: 0; color: var(--accent); font-size: 12.5px; font-weight: 550; padding: 2px 4px; border-radius: 6px; }
  .link:hover { background: var(--accent-soft); }
  .fns { display: flex; flex-direction: column; gap: 6px; }
  .fn { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(90px, 150px) auto; align-items: center; gap: 6px; }
  .expr { min-width: 0; background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: var(--r-sm); transition: border-color var(--t); }
  .expr:focus-within { border-color: var(--accent); }
  .fn.bad .expr { border-color: var(--danger); }
  .expr :global(.cm-content) { padding: 4px 0 !important; }
  .expr :global(.cm-line), .expr :global(.cm-static) { padding: 0 9px !important; }
  .expr :global(.cm-static) { padding: 4px 9px !important; min-height: 0; overflow: hidden; }
  .expr :global(.cm-scroller) { overflow-x: auto; overflow-y: hidden; }
  .swatch { position: relative; width: 18px; height: 18px; border-radius: 50%; background: var(--c); cursor: pointer; flex: none; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2); }
  .swatch:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .swatch input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; border: 0; padding: 0; }
  input:not([type]), input.lbl { background: var(--surface-2); border: 1px solid var(--border-strong); color: var(--fg); border-radius: var(--r-sm); padding: 4px 8px; font-size: 13px; min-width: 0; outline: none; transition: border-color var(--t); }
  input:not([type]):focus, input.lbl:focus { border-color: var(--accent); }
  input[aria-invalid="true"] { border-color: var(--danger); }
  .lbl { font-family: var(--font-ui); }
  .icon { background: none; border: 0; color: var(--muted); padding: 4px; border-radius: 6px; display: grid; }
  .icon:hover:not(:disabled) { background: var(--surface-3); color: var(--fg); }
  .icon:disabled { opacity: 0.3; cursor: default; }
  .err { color: var(--danger); font-size: 11.5px; line-height: 1.35; }
  .row-err { grid-column: 2 / -1; }
  .add { align-self: flex-start; display: inline-flex; align-items: center; gap: 4px; background: none; border: 1px dashed var(--border-strong); color: var(--fg-2); font-size: 12px; font-weight: 550; padding: 2px 10px 2px 7px; border-radius: 999px; margin-left: 24px; }
  .add:hover { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
  .axes { display: flex; flex-wrap: wrap; gap: 8px 22px; padding-left: 24px; }
  .axis { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; }
  .field { display: inline-grid; grid-template-columns: auto auto; align-items: center; gap: 2px 6px; }
  .field label { font-size: 12px; color: var(--muted); }
  .field input { width: 82px; }
  .field.var input { width: 48px; }
  .field .err { grid-column: 1 / -1; max-width: 180px; }
  .check { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--fg-2); padding-top: 4px; }
  .check input { accent-color: var(--accent); }
  .note { margin: 0; padding-left: 24px; font-size: 11.5px; color: var(--muted); line-height: 1.45; }
  .note code { font-family: var(--font-mono); font-size: 11px; }
  .mono { font-family: var(--font-mono); }
  .summary { display: flex; align-items: center; gap: 8px; padding: 9px 96px 9px 4px; min-width: 0; }
  .sum { flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 8px; background: none; border: 0; padding: 2px 0; color: var(--fg-2); text-align: left; cursor: pointer; }
  .sum:hover .desc { color: var(--fg); }
  .badge { flex: none; font-size: 10.5px; font-weight: 700; letter-spacing: 0.04em; color: var(--accent); background: var(--accent-soft); border-radius: 999px; padding: 1px 7px; }
  .desc { font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* Printed, a plot cell is only its chart: no separator above it. */
  @media print { .pc :global(.outs) { border-top: 0; } }
  :global(html.printing) .pc :global(.outs) { border-top: 0; }
  @media (max-width: 640px) {
    .fn { grid-template-columns: auto minmax(0, 1fr) auto; }
    .fn .lbl { grid-column: 2 / 3; grid-row: 2; }
    .axes, .note, .add { padding-left: 0; margin-left: 0; }
  }
</style>
