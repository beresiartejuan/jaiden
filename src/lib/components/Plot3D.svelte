<script lang="ts">
  import { onMount } from "svelte";
  import Latex from "./Latex.svelte";
  import Icon from "./Icon.svelte";
  import { showToast, errMsg } from "../ui/state.svelte";
  import { save } from "@tauri-apps/plugin-dialog";
  import { writeBinary } from "../api";
  import { PALETTE } from "../ui/plotRender";
  import { GRADIENT, type Plot3DItem } from "../ui/plot3d";
  import { plotKey, registerPlot3D, currentTheme } from "../ui/plotExport";
  import type { Scene3D } from "../ui/plot3dScene";

  let { item, cellId = "", index = 0 }: { item: Plot3DItem; cellId?: string; index?: number } = $props();
  const key = $derived(plotKey(cellId, index));

  const HEIGHT = 380;

  let canvas: HTMLCanvasElement;
  let wrap: HTMLDivElement;
  let w = 0;
  let scene: Scene3D | null = null;
  let frame = 0;
  let mounted = false;
  let building = 0;
  let wireframe = $state(false);
  let loadError = $state("");
  const several = $derived(item.series.length > 1);

  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      scene?.render();
    });
  }

  function applySize() {
    if (!scene || w < 20) return;
    scene.resize(w, HEIGHT, window.devicePixelRatio || 1);
  }

  /** (Re)creates the three.js scene for the current item. three.js is loaded on first use. */
  async function build() {
    const my = ++building;
    scene?.dispose();
    scene = null;
    try {
      const { createScene } = await import("../ui/plot3dScene");
      if (my !== building || !mounted) return;
      // A lost/disposed context needs a fresh canvas element, so only reuse it for the first scene.
      scene = createScene(canvas, item, { theme: currentTheme(), wireframe, onInvalidate: schedule });
      loadError = "";
      applySize();
    } catch (e) {
      loadError = `No se pudo iniciar el gráfico 3D (¿WebGL no disponible?): ${errMsg(e)}`;
    }
  }

  $effect(() => {
    void item;
    if (mounted) build();
  });

  function toggleWire() {
    wireframe = !wireframe;
    scene?.setWireframe(wireframe);
  }

  function reset() {
    scene?.resetView();
  }

  function snapshot(width: number, height: number, theme: "light" | "dark"): Promise<Blob> {
    if (!scene) return Promise.reject(new Error("El gráfico 3D no está disponible."));
    return scene.snapshot(width, height, theme);
  }

  const snap = (theme: "light" | "dark") => snapshot(1600, 900, theme);

  async function copyPng() {
    try {
      const blob = await snap(currentTheme());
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
      const blob = await snap(currentTheme());
      await writeBinary(path, new Uint8Array(await blob.arrayBuffer()));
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
      applySize();
    });
    ro.observe(wrap);
    const mo = new MutationObserver(() => scene?.setTheme(currentTheme()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const unreg = registerPlot3D(key, { snapshot });
    build();
    return () => {
      mounted = false;
      building++;
      unreg();
      ro.disconnect();
      mo.disconnect();
      if (frame) cancelAnimationFrame(frame);
      scene?.dispose();
      scene = null;
    };
  });
</script>

<div class="plot">
  <div class="head">
    <div class="legend">
      {#if several}
        {#each item.series as s, i}
          <span class="chip"><i style="background:{PALETTE[i % PALETTE.length]}"></i><Latex tex={s.latex || s.label} /></span>
        {/each}
      {:else}
        <span class="chip">
          <i class="grad" style="background:linear-gradient(90deg,{GRADIENT[currentTheme()].join(',')})"></i>
          <Latex tex={item.series[0]?.latex || item.series[0]?.label || ""} />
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
    <canvas
      bind:this={canvas}
      data-plot-key={key}
      style="height:{HEIGHT}px"
      title="Arrastra para rotar · Rueda: zoom · Clic derecho y arrastra: desplazar · Doble clic: restablecer vista"
      ondblclick={reset}
      oncontextmenu={(e) => e.preventDefault()}
    ></canvas>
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
  .err { position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; text-align: center; color: var(--fg-2); font-size: 13px; }
  .hint { padding: 2px 6px 6px; font-size: 11.5px; color: var(--muted); }
</style>
