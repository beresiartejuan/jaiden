<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import Latex from "./Latex.svelte";
  import Icon from "./Icon.svelte";
  import { errMsg } from "../ui/state.svelte";
  import { sampleSurface } from "../api";
  import { copyPlotPng, savePlotPng } from "../ui/plotActions";
  import { PALETTE } from "../ui/plotRender";
  import { GRADIENT, itemRanges, type Plot3DItem } from "../ui/plot3d";
  import { plotKey, registerPlot3D, currentTheme } from "../ui/plotExport";
  import type { Scene3D, SceneView } from "../ui/plot3dScene";
  import { acquireLive, releaseLive, touchLive } from "../ui/plot3dPool";

  let {
    item,
    cellId = "",
    index = 0,
    params,
  }: {
    item: Plot3DItem;
    cellId?: string;
    index?: number;
    /** Plot cells: current values of the adjustable constants (they may differ from the run's `item.vars`). */
    params?: Record<string, number>;
  } = $props();
  const key = $derived(plotKey(cellId, index));

  const HEIGHT = 380;

  // Only plots near the viewport own a WebGL context (see plot3dPool); the rest show a PNG snapshot.
  let canvas = $state<HTMLCanvasElement>();
  let wrap: HTMLDivElement;
  let w = 0;
  let scene: Scene3D | null = null;
  let frame = 0;
  let mounted = false;
  let building = 0;
  let visible = false;
  let savedView: SceneView | null = null;
  let lastSnap = "";
  let snapTimer: ReturnType<typeof setTimeout> | undefined;
  const uid = `p3d-${Math.random().toString(36).slice(2)}`;
  let wireframe = $state(false);
  let loadError = $state("");
  /** The live scene is drawn (three.js loaded and the surface built). */
  let ready = $state(false);
  /** True while this plot owns a renderer + canvas. */
  let live = $state(false);
  /** Bumped to force a fresh <canvas> (a disposed/lost context cannot be reused). */
  let gen = $state(0);
  let snapUrl = $state("");
  /** The surfaces on screen: `item`, or `item` sampled again with other constant values (sliders). */
  let cur: Plot3DItem = untrack(() => item);
  /** z range kept while constants change (only grows), so the box does not refit every frame. */
  let heldZ: [number, number] | null = null;
  let wantVars: Record<string, number> = {};
  let inflight = false;
  let again = false;

  const sameVars = (a: Record<string, number>, b: Record<string, number>) =>
    Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

  function effectiveVars(): Record<string, number> {
    const v = { ...item.vars };
    // Constants only used in a range bound are not in `vars`: they need a run, not a resample.
    for (const name of item.params ?? []) if (name in v && typeof params?.[name] === "number") v[name] = params[name];
    return v;
  }

  /** Samples the surfaces again with the wanted constant values (one request in flight, latest wins). */
  async function resample() {
    if (inflight) {
      again = true;
      return;
    }
    inflight = true;
    const base = item;
    const vars = wantVars;
    try {
      const res = await Promise.all(
        base.series.map((s) =>
          sampleSurface({
            expr: s.expr,
            xVar: base.xVar,
            yVar: base.yVar,
            xMin: base.xMin,
            xMax: base.xMax,
            yMin: base.yMin,
            yMax: base.yMax,
            nx: s.nx,
            ny: s.ny,
            vars: { ...vars },
          }),
        ),
      );
      if (base === item && mounted) {
        const next: Plot3DItem = { ...base, vars, series: base.series.map((s, i) => ({ ...s, xs: res[i].xs, ys: res[i].ys, zs: res[i].zs })) };
        const z = itemRanges(next).z;
        const prev = heldZ ?? scene?.getRanges().z ?? itemRanges(cur).z;
        heldZ = [Math.min(prev[0], z[0]), Math.max(prev[1], z[1])];
        cur = next;
        scene?.setData(cur, heldZ);
      }
    } catch {
      /* se mantiene la superficie anterior */
    } finally {
      inflight = false;
      if (again && mounted) {
        again = false;
        void resample();
      } else again = false;
    }
  }

  /** One chip per surface with its colour; a single uncoloured surface shows the height gradient instead. */
  const several = $derived(item.series.length > 1 || !!item.series[0]?.color);

  /** Keeps a recent PNG so the plot can be shown after the renderer is released or its context lost. */
  function captureSnap() {
    if (!scene || !canvas) return;
    try {
      lastSnap = canvas.toDataURL("image/png");
    } catch {
      /* se conserva la anterior */
    }
  }

  function noteRendered() {
    clearTimeout(snapTimer);
    snapTimer = setTimeout(captureSnap, 700);
  }

  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      scene?.render();
      noteRendered();
    });
  }

  function applySize() {
    if (!scene || w < 20) return;
    scene.resize(w, HEIGHT, window.devicePixelRatio || 1);
    noteRendered();
  }

  function onLost(e: Event) {
    e.preventDefault();
    deactivate(true); // the GPU dropped our context: fall back to the last snapshot
  }

  function stopScene() {
    clearTimeout(snapTimer);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!scene) return;
    canvas?.removeEventListener("webglcontextlost", onLost);
    savedView = scene.getView();
    scene.dispose();
    scene = null;
  }

  /** (Re)creates the three.js scene for the current item on a fresh canvas. three.js loads on first use. */
  async function build() {
    const my = ++building;
    ready = false;
    stopScene();
    gen++;
    await tick();
    if (my !== building || !mounted || !live || !canvas) return;
    try {
      const { createScene } = await import("../ui/plot3dScene");
      if (my !== building || !mounted || !live || !canvas) return;
      scene = createScene(canvas, cur, { theme: currentTheme(), wireframe, onInvalidate: schedule, zRange: heldZ ?? undefined });
      canvas.addEventListener("webglcontextlost", onLost);
      if (savedView) scene.setView(savedView);
      loadError = "";
      applySize();
      ready = true;
    } catch (e) {
      loadError = `No se pudo iniciar el gráfico 3D (¿WebGL no disponible?): ${errMsg(e)}`;
    }
  }

  function activate() {
    if (live || !mounted) return;
    live = true;
    acquireLive(uid, () => deactivate());
    build();
  }

  function deactivate(contextLost = false) {
    if (!live) return;
    if (!contextLost) captureSnap();
    building++; // cancels a pending build
    stopScene();
    live = false;
    snapUrl = lastSnap;
    releaseLive(uid);
  }

  $effect(() => {
    void item;
    // Only `item` is a dependency: build() reads and writes state (gen, ready), which would loop.
    untrack(() => {
      cur = item;
      heldZ = null;
      wantVars = effectiveVars();
      if (!sameVars(wantVars, item.vars)) void resample(); // a slider moved while the cell was running
      if (!mounted) return;
      if (live) build();
      else {
        lastSnap = "";
        snapUrl = "";
        if (visible) activate();
      }
    });
  });

  // Fast path for the sliders: new values resample the surfaces without running the cell.
  $effect(() => {
    void params;
    untrack(() => {
      const v = effectiveVars();
      if (sameVars(v, wantVars)) return;
      wantVars = v;
      void resample();
    });
  });

  function toggleWire() {
    wireframe = !wireframe;
    scene?.setWireframe(wireframe);
  }

  function reset() {
    if (scene) scene.resetView();
    else savedView = null;
  }

  /** Exports work for plots without a live renderer too: a temporary offscreen scene is built and freed. */
  async function snapshot(width: number, height: number, theme: "light" | "dark"): Promise<Blob> {
    if (scene) return scene.snapshot(width, height, theme);
    const { createScene } = await import("../ui/plot3dScene");
    const tmp = createScene(document.createElement("canvas"), cur, { theme, wireframe, zRange: heldZ ?? undefined });
    try {
      if (savedView) tmp.setView(savedView);
      return await tmp.snapshot(width, height, theme);
    } finally {
      tmp.dispose();
    }
  }

  const snap = (theme: "light" | "dark") => snapshot(1600, 900, theme);

  const copyPng = () => copyPlotPng(() => snap(currentTheme()));
  const savePng = () => savePlotPng(async () => new Uint8Array(await (await snap(currentTheme())).arrayBuffer()));

  onMount(() => {
    mounted = true;
    let roFrame = 0;
    let pendingW = w;
    const ro = new ResizeObserver((entries) => {
      pendingW = Math.floor(entries[entries.length - 1].contentRect.width);
      if (roFrame) return;
      roFrame = requestAnimationFrame(() => {
        roFrame = 0;
        if (pendingW === w) return;
        w = pendingW;
        applySize();
      });
    });
    ro.observe(wrap);
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        if (visible) activate();
        else deactivate();
      },
      { rootMargin: "250px 0px" },
    );
    io.observe(wrap);
    const mo = new MutationObserver(() => {
      scene?.setTheme(currentTheme());
      if (!live) {
        // The idle snapshot has the old theme: drop it (placeholder) until the plot is activated again.
        lastSnap = "";
        snapUrl = "";
      }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const unreg = registerPlot3D(key, { snapshot });
    return () => {
      mounted = false;
      building++;
      unreg();
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      if (roFrame) cancelAnimationFrame(roFrame);
      stopScene();
      releaseLive(uid);
    };
  });
</script>

<div class="plot">
  <div class="head">
    <div class="legend">
      {#if several}
        {#each item.series as s, i}
          <span class="chip"><i style="background:{s.color ?? PALETTE[i % PALETTE.length]}"></i>{#if s.name}<span>{s.name}</span>{:else}<Latex tex={s.latex || s.label} />{/if}</span>
        {/each}
      {:else}
        <span class="chip">
          <i class="grad" style="background:linear-gradient(90deg,{GRADIENT[currentTheme()].join(',')})"></i>
          {#if item.series[0]?.name}<span>{item.series[0].name}</span>{:else}<Latex tex={item.series[0]?.latex || item.series[0]?.label || ""} />{/if}
        </span>
      {/if}
    </div>
    <div class="tools">
      <button class="wire" class:on={wireframe} onclick={toggleWire} aria-pressed={wireframe} title="Mostrar u ocultar la malla">
        <span>Malla</span>
      </button>
      <button onclick={reset} title="Restablecer vista (doble clic)" aria-label="Restablecer vista"><Icon name="reset" size={15} /></button>
      <button onclick={copyPng} title="Copiar como imagen" aria-label="Copiar como imagen"><Icon name="copy" size={15} /></button>
      <button onclick={savePng} title="Guardar PNG" aria-label="Guardar PNG"><Icon name="image" size={15} /></button>
    </div>
  </div>
  <div class="cv" bind:this={wrap}>
    {#if live}
      {#key gen}
        <canvas
          bind:this={canvas}
          data-plot-key={key}
          style="height:{HEIGHT}px"
          title="Arrastra para rotar · Rueda: zoom · Clic derecho y arrastra: desplazar · Doble clic: restablecer vista"
          ondblclick={reset}
          onpointerdown={() => touchLive(uid)}
          oncontextmenu={(e) => e.preventDefault()}
        ></canvas>
      {/key}
    {:else}
      <div
        class="idle"
        data-plot-key={key}
        style="height:{HEIGHT}px"
        role="button"
        tabindex="0"
        title="Haz clic para activar el gráfico 3D"
        onclick={activate}
        onkeydown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), activate())}
      >
        {#if snapUrl}<img src={snapUrl} alt="Vista previa del gráfico 3D" />{/if}
        <span class="activate">Haz clic para activar</span>
      </div>
    {/if}
    {#if live && !ready && !loadError}<div class="loading delayed no-print" role="status"><span class="spinner"></span>Preparando el gráfico 3D…</div>{/if}
    {#if loadError}<div class="err">{loadError}</div>{/if}
  </div>
  <div class="hint">Arrastra para rotar · rueda para acercar · clic derecho para desplazar</div>
</div>

<style>
  .plot { background: var(--surface-2); border: 1px solid var(--border); border-radius: 12px; padding: 10px 10px 4px; }
  .head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; padding: 0 4px 6px; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
  .chip { display: inline-flex; align-items: center; gap: 7px; padding: 2px 10px; border-radius: 999px; background: var(--surface-3); font-size: 13px; }
  .chip i { width: 9px; height: 9px; border-radius: 50%; display: inline-block; flex: none; }
  .chip i.grad { width: 28px; height: 8px; border-radius: 4px; }
  .tools { display: flex; gap: 2px; align-items: center; opacity: 0.55; transition: opacity var(--t); }
  .plot:hover .tools { opacity: 1; }
  .tools button { background: none; border: 0; color: var(--fg-2); padding: 5px; border-radius: 7px; display: grid; }
  .tools button:hover { background: var(--surface-3); color: var(--fg); }
  .tools button.wire { display: inline-flex; align-items: center; padding: 3px 7px; font-family: inherit; font-size: 12px; font-weight: 500; line-height: 1; margin-right: 4px; }
  .tools button.wire.on { color: var(--accent-strong); background: var(--accent-soft); }
  .cv { width: 100%; position: relative; }
  canvas { display: block; width: 100%; cursor: grab; touch-action: none; }
  canvas:active { cursor: grabbing; }
  .idle { position: relative; display: grid; place-items: center; width: 100%; cursor: pointer; border-radius: 8px; outline: none; }
  .idle img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; opacity: 0.9; }
  .idle:focus-visible { box-shadow: 0 0 0 2px var(--accent); }
  .activate { position: relative; font-size: 12.5px; color: var(--fg-2); background: var(--surface-3); padding: 3px 12px; border-radius: 999px; }
  .idle:hover .activate { color: var(--fg); }
  .loading { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 9px; font-size: 12.5px; color: var(--muted); pointer-events: none; }
  .loading .spinner { color: var(--accent); }
  .err { position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; text-align: center; color: var(--fg-2); font-size: 13px; }
  .hint { padding: 2px 6px 6px; font-size: 11.5px; color: var(--muted); }
</style>
