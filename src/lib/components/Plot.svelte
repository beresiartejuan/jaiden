<script lang="ts">
  import { onMount } from "svelte";
  import { sampleFunction } from "../api";
    import Latex from "./Latex.svelte";
  import Icon from "./Icon.svelte";
  import { showToast, errMsg } from "../ui/state.svelte";
  import { save } from "@tauri-apps/plugin-dialog";
  import { writeBinary } from "../api";
  import { PALETTE, renderPlot, cssTheme, type PlotData, type PlotItem, type PlotTransform } from "../ui/plotRender";
  import { plotKey, registerPlot, plotToPngBlob, plotToPngBytes, currentTheme } from "../ui/plotExport";

  let { item, cellId = "", index = 0 }: { item: PlotItem; cellId?: string; index?: number } = $props();
  const key = $derived(plotKey(cellId, index));

  const HEIGHT = 330;

  type Data = PlotData;

  let canvas: HTMLCanvasElement;
  let wrap: HTMLDivElement;
  let w = 0;
  let data: Data[] = [];
  let x0 = 0;
  let x1 = 1;
  let hover: { mx: number; my: number } | null = null;
  let drag: { px: number; a: number; b: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ver = 0;
  let mounted = false;
  let tr: PlotTransform = { x0: 0, x1: 1, y0: 0, y1: 1, pw: 1, ph: 1, padL: 54, padT: 14 };

  function reset() {
    ver++;
    data = item.series.map((s) => ({ xs: s.xs, ys: s.ys }));
    x0 = item.xMin;
    x1 = item.xMax;
    if (!(x1 > x0)) x1 = x0 + 1;
    draw();
  }

  $effect(() => {
    void item;
    if (mounted) reset();
  });

  function draw() {
    if (!canvas || w < 20) return;
    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext("2d")!;
    tr = renderPlot(
      ctx,
      { x0, x1, data },
      { width: w, height: HEIGHT, dpr, theme: cssTheme(canvas), hover: drag ? null : hover },
    );
  }

  function scheduleResample() {
    clearTimeout(timer);
    timer = setTimeout(resample, 80);
  }

  async function resample() {
    const my = ++ver;
    const it = item;
    const span = x1 - x0;
    const a = x0 - span * 0.25;
    const b = x1 + span * 0.25;
    const n = Math.max(200, Math.round((it.series[0]?.xs.length ?? 1000) * 1.5));
    try {
      const res = await Promise.all(
        it.series.map((s) =>
          sampleFunction({ expr: s.expr, var: it.variable, xMin: a, xMax: b, samples: n, vars: { ...it.vars } }),
        ),
      );
      if (my !== ver) return;
      data = res;
      draw();
    } catch {
      /* se mantienen los datos anteriores */
    }
  }

  function localX(e: MouseEvent) {
    const r = canvas.getBoundingClientRect();
    return { mx: e.clientX - r.left, my: e.clientY - r.top };
  }

  function onwheel(e: WheelEvent) {
    e.preventDefault();
    const { mx } = localX(e);
    const frac = Math.min(1, Math.max(0, (mx - tr.padL) / tr.pw));
    const xc = x0 + frac * (x1 - x0);
    const f = Math.exp(Math.max(-200, Math.min(200, e.deltaY)) * 0.0015);
    let span = (x1 - x0) * f;
    span = Math.min(1e9, Math.max(1e-9, span));
    x0 = xc - frac * span;
    x1 = x0 + span;
    draw();
    scheduleResample();
  }

  function onpointerdown(e: PointerEvent) {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { px: e.clientX, a: x0, b: x1 };
    canvas.style.cursor = "grabbing";
  }

  function onpointermove(e: PointerEvent) {
    if (drag) {
      const dx = ((e.clientX - drag.px) / tr.pw) * (drag.b - drag.a);
      x0 = drag.a - dx;
      x1 = drag.b - dx;
      draw();
      scheduleResample();
    } else {
      hover = localX(e);
      draw();
    }
  }

  function onpointerup() {
    drag = null;
    canvas.style.cursor = "crosshair";
  }

  function onleave() {
    hover = null;
    draw();
  }

  function exportOpts() {
    return { width: 1600, height: 900, theme: currentTheme(), key } as const;
  }

  async function copyPng() {
    try {
      const blob = await plotToPngBlob(item, exportOpts());
      if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast("Gráfico copiado al portapapeles.", "success", 2500);
    } catch {
      showToast("No se pudo copiar el gráfico al portapapeles.", "error");
    }
  }

  async function savePng() {
    try {
      const selected = await save({
        title: "Guardar gráfico",
        defaultPath: "grafico.png",
        filters: [{ name: "Imagen PNG", extensions: ["png"] }],
      });
      if (!selected) return;
      const path = selected.toLowerCase().endsWith(".png") ? selected : `${selected}.png`;
      await writeBinary(path, await plotToPngBytes(item, exportOpts()));
      showToast(`Gráfico guardado en ${path}`, "success", 3500);
    } catch (e) {
      showToast(errMsg(e), "error");
    }
  }

  onMount(() => {
    mounted = true;
    const ro = new ResizeObserver((entries) => {
      const nw = Math.floor(entries[0].contentRect.width);
      if (nw === w) return;
      w = nw;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(HEIGHT * dpr);
      draw();
    });
    ro.observe(wrap);
    const mo = new MutationObserver(() => draw());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    canvas.addEventListener("wheel", onwheel, { passive: false });
    reset();
    const unreg = registerPlot(key, {
      getItem: () => item,
      getView: () => ({ x0, x1, data }),
    });
    return () => {
      unreg();
      ro.disconnect();
      mo.disconnect();
      clearTimeout(timer);
      canvas.removeEventListener("wheel", onwheel);
    };
  });
</script>

<div class="plot">
  <div class="head">
    <div class="legend">
      {#each item.series as s, i}
        <span class="chip"><i style="background:{PALETTE[i % PALETTE.length]}"></i><Latex tex={s.latex || s.label} /></span>
      {/each}
    </div>
    <div class="tools">
      <button onclick={reset} title="Restablecer vista (doble clic)" aria-label="Restablecer vista"><Icon name="reset" size={15} /></button>
      <button onclick={copyPng} title="Copiar como imagen" aria-label="Copiar como imagen"><Icon name="copy" size={15} /></button>
      <button onclick={savePng} title="Guardar PNG" aria-label="Guardar PNG"><Icon name="image" size={15} /></button>
    </div>
  </div>
  <div class="cv" bind:this={wrap}>
    <canvas
      bind:this={canvas}
      data-plot-key={key}
      style="height:{HEIGHT}px"
      {onpointerdown}
      {onpointermove}
      {onpointerup}
      onpointercancel={onpointerup}
      onpointerleave={onleave}
      ondblclick={reset}
    ></canvas>
  </div>
</div>

<style>
  .plot { background: var(--surface-2); border: 1px solid var(--border); border-radius: 12px; padding: 10px 10px 4px; }
  .head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; padding: 0 4px 6px; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
  .chip { display: inline-flex; align-items: center; gap: 7px; padding: 2px 10px; border-radius: 999px; background: var(--surface-3); font-size: 13px; }
  .chip i { width: 9px; height: 9px; border-radius: 50%; display: inline-block; flex: none; }
  .tools { display: flex; gap: 2px; opacity: 0.55; transition: opacity var(--t); }
  .plot:hover .tools { opacity: 1; }
  .tools button { background: none; border: 0; color: var(--fg-2); padding: 5px; border-radius: 7px; display: grid; }
  .tools button:hover { background: var(--surface-3); color: var(--fg); }
  .cv { width: 100%; }
  canvas { display: block; width: 100%; cursor: crosshair; touch-action: none; }
</style>
