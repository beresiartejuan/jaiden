<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { sampleFunction } from "../api";
  import Latex from "./Latex.svelte";
  import Icon from "./Icon.svelte";
  import { copyPlotPng, savePlotPng } from "../ui/plotActions";
  import { PALETTE, fitY, renderPlot, cssTheme, zoomRange, type PlotData, type PlotItem, type PlotTransform } from "../ui/plotRender";
  import { plotKey, registerPlot, plotToPngBlob, plotToPngBytes, currentTheme } from "../ui/plotExport";

  let {
    item,
    cellId = "",
    index = 0,
    params,
  }: {
    item: PlotItem;
    cellId?: string;
    index?: number;
    /** Plot cells: current values of the adjustable constants (they may differ from the run's `item.vars`). */
    params?: Record<string, number>;
  } = $props();
  const key = $derived(plotKey(cellId, index));

  const HEIGHT = 330;
  /** Vertical drag distance (px) that switches a plot from automatic to manual y. */
  const Y_DRAG_THRESHOLD = 3;
  /** Resampling budget: samples per device-pixel column of the plot (over the 1.5× window requested). */
  const SAMPLES_PER_COLUMN = 12;
  /** Backend limit for one sampling request. */
  const MAX_SAMPLES = 100_000;

  type Data = PlotData;

  let canvas: HTMLCanvasElement;
  let wrap: HTMLDivElement;
  let w = 0;
  let data: Data[] = [];
  let x0 = 0;
  let x1 = 1;
  /** Automatic y (fit to visible data) or manual [yMin, yMax]. Reactive: drives the toolbar button. */
  let yAuto = $state(true);
  let yMin = 0;
  let yMax = 1;
  let hover: { mx: number; my: number } | null = null;
  let drag: { px: number; py: number; a: number; b: number; ya: number; yb: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ver = 0;
  /** A resample is in flight / another one was requested meanwhile (only the latest view matters). */
  let inflight = false;
  let again = false;
  let loading = $state(false);
  /** Some series oscillates beyond screen resolution (drawn as its envelope). */
  let oscillates = $state(false);
  let frame = 0;
  let mounted = false;
  let tr: PlotTransform = { x0: 0, x1: 1, y0: 0, y1: 1, pw: 1, ph: 1, padL: 54, padT: 14 };
  /** Values the data on screen was sampled with, and the ones wanted (they differ while a slider moves). */
  let dataVars: Record<string, number> = {};
  let wantVars: Record<string, number> = {};
  /** The y range was fixed by a slider change (not by the user): it only grows while constants change. */
  let yHeld = false;

  const sameVars = (a: Record<string, number>, b: Record<string, number>) =>
    Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

  /** The run's values with the current slider values of its constants on top. */
  function effectiveVars(): Record<string, number> {
    const v = { ...item.vars };
    // Constants only used in a range bound are not in `vars`: they need a run, not a resample.
    for (const name of item.params ?? []) if (name in v && typeof params?.[name] === "number") v[name] = params[name];
    return v;
  }

  function reset() {
    ver++;
    dataVars = { ...item.vars };
    wantVars = effectiveVars();
    yHeld = false;
    data = item.series.map((s) => ({ xs: s.xs, ys: s.ys }));
    x0 = item.xMin;
    x1 = item.xMax;
    if (!(x1 > x0)) x1 = x0 + 1;
    // Plot cells can fix the y range in their form; the toolbar's "Y auto" still frees it.
    yAuto = !item.yView;
    if (item.yView) [yMin, yMax] = item.yView;
    draw();
    // A slider moved while the cell was running: catch up with its current value.
    if (!sameVars(wantVars, dataVars)) void resample();
  }

  $effect(() => {
    void item;
    if (mounted) untrack(reset);
  });

  // Fast path for the sliders: sample again with the new values (one request in flight, latest wins),
  // without running the cell. The view (zoom, pan) is kept.
  $effect(() => {
    void params;
    untrack(() => {
      if (!mounted) return;
      const v = effectiveVars();
      if (sameVars(v, wantVars)) return;
      wantVars = v;
      void resample();
    });
  });

  /** Only plots near the viewport are drawn; the rest are marked dirty and drawn when they scroll into view. */
  let visible = true;
  let dirty = false;

  /** Coalesces redraws to one per animation frame (wheel and pointer events can come much faster). */
  function draw() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      drawNow();
    });
  }

  function drawNow() {
    if (!canvas || w < 20) return;
    if (!visible) {
      dirty = true;
      return;
    }
    dirty = false;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(w * dpr);
    const ch = Math.round(HEIGHT * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext("2d")!;
    tr = renderPlot(
      ctx,
      { x0, x1, data, yAuto, yMin, yMax },
      { width: w, height: HEIGHT, dpr, theme: cssTheme(canvas), hover: drag ? null : hover, colors: item.series.map((s) => s.color) },
    );
    oscillates = !!tr.oscillates;
  }

  function scheduleResample() {
    clearTimeout(timer);
    timer = setTimeout(resample, 80);
  }

  /**
   * Samples the current view again (with a margin for panning). At most one request per plot is
   * in flight: views requested meanwhile collapse into a single follow-up for the latest one.
   * The old curve stays on screen until the new data arrives.
   */
  async function resample() {
    if (inflight) {
      again = true;
      return;
    }
    inflight = true;
    loading = true;
    const my = ++ver;
    const it = item;
    const vars = wantVars;
    const span = x1 - x0;
    const a = x0 - span * 0.25;
    const b = x1 + span * 0.25;
    // Bounded by the pixels on screen, not only by the original sampling (whose refined
    // output can be several times the requested count).
    const cols = Math.max(1, Math.round(tr.pw * (window.devicePixelRatio || 1)));
    const want = Math.round((it.series[0]?.xs.length ?? 1000) * 1.5);
    const n = Math.min(MAX_SAMPLES, Math.max(200, Math.min(want, SAMPLES_PER_COLUMN * cols)));
    try {
      const res = await Promise.all(
        it.series.map((s) =>
          sampleFunction({ expr: s.expr, var: it.variable, xMin: a, xMax: b, samples: n, vars: { ...vars } }),
        ),
      );
      if (my === ver) {
        if (!sameVars(vars, dataVars)) holdY(res);
        data = res;
        dataVars = vars;
        draw();
      }
    } catch {
      /* se mantienen los datos anteriores */
    } finally {
      inflight = false;
      if (again && mounted) {
        again = false;
        void resample();
      } else {
        again = false;
        loading = false;
      }
    }
  }

  /**
   * New data for other constant values: an automatic y range would refit every frame and hide the
   * change (a*sin(x) would look the same for every a). Keep the range on screen instead, and only
   * let it grow to fit the new curve; "Y auto" fits it again.
   */
  function holdY(next: Data[]) {
    if (yAuto) {
      yAuto = false;
      yHeld = true;
      [yMin, yMax] = [tr.y0, tr.y1];
    }
    if (!yHeld) return;
    const [lo, hi] = fitY(next, x0, x1);
    if (Number.isFinite(lo) && Number.isFinite(hi)) {
      yMin = Math.min(yMin, lo);
      yMax = Math.max(yMax, hi);
    }
  }

  function localX(e: MouseEvent) {
    const r = canvas.getBoundingClientRect();
    return { mx: e.clientX - r.left, my: e.clientY - r.top };
  }

  /**
   * Wheel: plain = zoom X around the cursor; Shift = zoom Y only; Ctrl/Cmd (also trackpad pinch,
   * which the browser reports as ctrlKey wheel events) = zoom both axes. Zooming Y makes it manual.
   */
  function onwheel(e: WheelEvent) {
    e.preventDefault(); // also stops Ctrl+wheel from page-zooming the webview
    const ctrl = e.ctrlKey || e.metaKey;
    const zoomX = ctrl || !e.shiftKey;
    const zoomY = ctrl || e.shiftKey;
    // Some platforms turn Shift+wheel into horizontal scrolling (deltaY 0, deltaX set).
    let d = e.shiftKey && e.deltaY === 0 ? e.deltaX : e.deltaY;
    if (e.deltaMode === 1) d *= 16; // line units
    if (!d) return;
    const f = Math.exp(Math.max(-200, Math.min(200, d)) * 0.0015);
    const { mx, my } = localX(e);
    const fx = (mx - tr.padL) / tr.pw;
    const fy = (tr.padT + tr.ph - my) / tr.ph; // fraction from the bottom edge
    if (zoomX) {
      [x0, x1] = zoomRange(x0, x1, fx, f);
      scheduleResample();
    }
    if (zoomY) {
      // Start from the range currently shown, so the anchor stays under the cursor (several
      // wheel events can arrive before the next frame redraws and updates `tr`).
      [yMin, yMax] = yAuto ? zoomRange(tr.y0, tr.y1, fy, f) : zoomRange(yMin, yMax, fy, f);
      yAuto = false;
      yHeld = false;
    }
    draw();
  }

  function onpointerdown(e: PointerEvent) {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { px: e.clientX, py: e.clientY, a: x0, b: x1, ya: tr.y0, yb: tr.y1 };
    canvas.style.cursor = "grabbing";
  }

  function onpointermove(e: PointerEvent) {
    if (drag) {
      const dx = ((e.clientX - drag.px) / tr.pw) * (drag.b - drag.a);
      const nx0 = drag.a - dx;
      const nx1 = drag.b - dx;
      if (nx0 !== x0 || nx1 !== x1) {
        x0 = nx0;
        x1 = nx1;
        scheduleResample();
      }
      // A vertical drag on an automatic plot switches to manual, starting from the range on screen.
      if (yAuto && Math.abs(e.clientY - drag.py) >= Y_DRAG_THRESHOLD) {
        yAuto = false;
        yHeld = false;
        drag.ya = tr.y0;
        drag.yb = tr.y1;
        drag.py = e.clientY;
      }
      if (!yAuto) {
        const dy = ((e.clientY - drag.py) / tr.ph) * (drag.yb - drag.ya);
        yMin = drag.ya + dy;
        yMax = drag.yb + dy;
      }
      draw();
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

  /** Toolbar: return the y axis to automatic fitting. */
  function autoY() {
    if (yAuto) return;
    yAuto = true;
    yHeld = false;
    draw();
  }

  function exportOpts() {
    return { width: 1600, height: 900, theme: currentTheme(), key } as const;
  }

  const copyPng = () => copyPlotPng(() => plotToPngBlob(item, exportOpts()));
  const savePng = () => savePlotPng(() => plotToPngBytes(item, exportOpts()));

  onMount(() => {
    mounted = true;
    // Resize notifications are coalesced to one redraw per frame.
    let roFrame = 0;
    let pendingW = w;
    const ro = new ResizeObserver((entries) => {
      pendingW = Math.floor(entries[entries.length - 1].contentRect.width);
      if (roFrame) return;
      roFrame = requestAnimationFrame(() => {
        roFrame = 0;
        if (pendingW === w) return;
        w = pendingW;
        drawNow();
      });
    });
    ro.observe(wrap);
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible && dirty) draw();
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(wrap);
    const mo = new MutationObserver(() => draw());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    canvas.addEventListener("wheel", onwheel, { passive: false });
    reset();
    const unreg = registerPlot(key, {
      getItem: () => item,
      getView: () => ({ x0, x1, data, yAuto, yMin, yMax }),
    });
    return () => {
      mounted = false;
      if (frame) cancelAnimationFrame(frame);
      unreg();
      ro.disconnect();
      io.disconnect();
      if (roFrame) cancelAnimationFrame(roFrame);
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
        <span class="chip"><i style="background:{s.color ?? PALETTE[i % PALETTE.length]}"></i>{#if s.name}<span class="name">{s.name}</span>{:else}<Latex tex={s.latex || s.label} />{/if}</span>
      {/each}
    </div>
    <div class="tools" class:manual={!yAuto}>
      <button
        class="yauto"
        class:on={yAuto}
        onclick={autoY}
        aria-pressed={yAuto}
        title="Ajuste automático del eje Y"
        aria-label="Ajuste automático del eje Y"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/></svg>
        <span>Y auto</span>
      </button>
      <button onclick={reset} title="Restablecer vista (doble clic)" aria-label="Restablecer vista"><Icon name="reset" size={15} /></button>
      <button onclick={copyPng} title="Copiar como imagen" aria-label="Copiar como imagen"><Icon name="copy" size={15} /></button>
      <button onclick={savePng} title="Guardar PNG" aria-label="Guardar PNG"><Icon name="image" size={15} /></button>
    </div>
  </div>
  <div class="cv" bind:this={wrap}>
    {#if oscillates || loading}
      <div class="status no-print" class:delayed={!oscillates}>
        {#if loading}<span class="spinner delayed" role="status" aria-label="Calculando"></span>{/if}
        {#if oscillates}<span>Oscila más rápido de lo que se puede dibujar: se muestra la envolvente</span>{/if}
      </div>
    {/if}
    <canvas
      bind:this={canvas}
      data-plot-key={key}
      style="height:{HEIGHT}px"
      title="Rueda: zoom en X · Mayús+rueda: zoom en Y · Ctrl+rueda: zoom en X e Y · Arrastrar: desplazar · Doble clic: restablecer"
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
  .tools { display: flex; gap: 2px; align-items: center; opacity: 0.55; transition: opacity var(--t); }
  .plot:hover .tools, .tools.manual { opacity: 1; }
  .tools button { background: none; border: 0; color: var(--fg-2); padding: 5px; border-radius: 7px; display: grid; }
  .tools button:hover { background: var(--surface-3); color: var(--fg); }
  .tools button.yauto { display: inline-flex; align-items: center; gap: 4px; padding: 3px 7px; font-family: inherit; font-size: 12px; font-weight: 500; line-height: 1; margin-right: 4px; }
  .tools button.yauto.on { color: var(--accent-strong); background: var(--accent-soft); }
  .cv { width: 100%; position: relative; }
  .status { position: absolute; top: 18px; right: 24px; display: flex; align-items: center; gap: 7px; max-width: calc(100% - 90px); padding: 2px 8px; border-radius: 7px; background: color-mix(in srgb, var(--surface-2) 85%, transparent); font-size: 11.5px; color: var(--muted); pointer-events: none; }
  .status .spinner { color: var(--accent); flex: none; }
  canvas { display: block; width: 100%; cursor: crosshair; touch-action: none; }
</style>
