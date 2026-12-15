<script lang="ts">
  import Icon from "./Icon.svelte";
  import { baseName, displayDir, timeAgoMs } from "../home/library";
  import { loadPreview, previews } from "../home/previews.svelte";

  let {
    path,
    home,
    pinned = false,
    onopen,
    onmenu,
    onlocate,
    onremove,
    ondragstart,
  }: {
    path: string;
    home: string | null;
    pinned?: boolean;
    onopen: () => void;
    /** Opens the actions menu at the given viewport point (from the ⋯ button or a right click). */
    onmenu: (x: number, y: number, opener: HTMLElement) => void;
    /** "Buscar…" on a missing file. */
    onlocate: () => void;
    onremove: () => void;
    ondragstart?: (e: DragEvent) => void;
  } = $props();

  const pv = $derived(previews[path]);
  const missing = $derived(pv?.exists === false);
  let el: HTMLElement;

  // Load the preview only when the card scrolls into view.
  $effect(() => {
    const p = path;
    if (typeof IntersectionObserver === "undefined") {
      loadPreview(p);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) loadPreview(p);
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  });

  function menuFromButton(e: MouseEvent) {
    const b = e.currentTarget as HTMLElement;
    const r = b.getBoundingClientRect();
    onmenu(r.right, r.bottom + 4, b);
  }
  function context(e: MouseEvent) {
    e.preventDefault();
    onmenu(e.clientX, e.clientY, (el.querySelector(".open") as HTMLElement) ?? el);
  }
  function key(e: KeyboardEvent) {
    if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
      e.preventDefault();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      onmenu(r.left + 24, r.top + 24, e.currentTarget as HTMLElement);
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="card" class:missing bind:this={el} oncontextmenu={context} draggable={!missing} {ondragstart} role="group" aria-label={baseName(path)}>
  <button class="open" onclick={() => (missing ? onlocate() : onopen())} onkeydown={key} title={path}>
    <span class="name">
      {#if pinned}<span class="pin" title="Fijada"><Icon name="pin" size={13} /></span>{/if}
      <span class="nm">{baseName(path)}</span>
    </span>
    <span class="dir">{displayDir(path, home)}</span>
    {#if missing}
      <span class="gone">No encontrado</span>
    {:else if pv?.error}
      <span class="err">{pv.error}</span>
    {:else}
      <span class="prev" aria-hidden={!pv}>
        {#if pv}
          {#if pv.title && pv.title !== baseName(path)}<span class="ptitle">{pv.title}</span>{/if}
          {#each pv.snippet as l, i (i)}<span class="pline">{l}</span>{/each}
          {#if !pv.title && pv.snippet.length === 0}<span class="pline empty">Hoja vacía</span>{/if}
        {:else}
          <span class="sk w70"></span><span class="sk w90"></span><span class="sk w50"></span>
        {/if}
      </span>
    {/if}
    <span class="meta">
      {#if pv?.modifiedMs && !missing}{timeAgoMs(pv.modifiedMs)}{/if}
      {#if pv && pv.cellCount > 0 && !missing}<span class="cells">· {pv.cellCount} {pv.cellCount === 1 ? "celda" : "celdas"}</span>{/if}
    </span>
  </button>
  <button class="more" aria-label="Acciones de {baseName(path)}" aria-haspopup="menu" onclick={menuFromButton}><Icon name="dots" size={16} /></button>
  {#if missing}
    <div class="fix">
      <button onclick={onlocate}>Buscar…</button>
      <button onclick={onremove}>Quitar</button>
    </div>
  {/if}
</div>

<style>
  .card { position: relative; display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); transition: border-color var(--t), box-shadow var(--t), transform var(--t); min-width: 0; }
  .card:hover, .card:focus-within { border-color: var(--border-strong); box-shadow: var(--shadow); }
  .card.missing { opacity: 0.62; }
  .open { display: flex; flex-direction: column; align-items: stretch; gap: 3px; text-align: left; background: none; border: 0; color: var(--fg); padding: 12px 14px 10px; border-radius: var(--radius); min-width: 0; flex: 1; cursor: pointer; }
  .open:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  .name { display: flex; align-items: center; gap: 5px; padding-right: 26px; min-width: 0; }
  .nm { font-size: 14.5px; font-weight: 620; letter-spacing: -0.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pin { color: var(--accent); display: inline-flex; flex: none; }
  .dir { font-size: 11.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .prev { display: flex; flex-direction: column; gap: 2px; margin: 8px 0 6px; min-height: 58px; padding: 7px 9px; background: var(--surface-2); border-radius: 8px; overflow: hidden; }
  .ptitle { font-size: 12px; font-weight: 600; color: var(--fg-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pline { font-family: var(--font-mono); font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pline.empty { font-family: var(--font-ui); font-style: italic; }
  .sk { height: 8px; border-radius: 4px; background: var(--surface-3); margin: 3px 0; }
  .w50 { width: 50%; } .w70 { width: 70%; } .w90 { width: 90%; }
  .gone, .err { margin: 8px 0 6px; padding: 7px 9px; min-height: 58px; box-sizing: border-box; font-size: 12.5px; border-radius: 8px; background: var(--danger-soft); color: var(--danger); }
  .err { color: var(--muted); background: var(--surface-2); }
  .meta { font-size: 11.5px; color: var(--muted); min-height: 15px; }
  .more { position: absolute; top: 8px; right: 8px; width: 28px; height: 28px; display: grid; place-items: center; background: none; border: 0; border-radius: 8px; color: var(--muted); opacity: 0; transition: opacity var(--t), background var(--t); }
  .card:hover .more, .card:focus-within .more, .more:focus-visible { opacity: 1; }
  .more:hover { background: var(--surface-3); color: var(--fg); }
  .more:focus-visible { outline: 2px solid var(--accent); }
  @media (hover: none) { .more { opacity: 1; } }
  .fix { display: flex; gap: 6px; padding: 0 12px 10px; }
  .fix button { background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 8px; padding: 4px 10px; font-size: 12.5px; color: var(--fg); }
  .fix button:hover { background: var(--surface-3); }
  .card[draggable="true"]:active { cursor: grabbing; }
</style>
