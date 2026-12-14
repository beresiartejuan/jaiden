<script lang="ts">
  import type { Snippet } from "svelte";
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  let {
    title,
    onclose,
    children,
    footer,
    width = 520,
  }: { title: string; onclose: () => void; children: Snippet; footer?: Snippet; width?: number } = $props();
  let box: HTMLDivElement;

  onMount(() => {
    const prev = document.activeElement as HTMLElement | null;
    (box.querySelector("[data-autofocus]") as HTMLElement | null ?? box).focus();
    return () => prev?.focus?.();
  });

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onclose();
    } else if (e.key === "Tab") {
      const f = [...box.querySelectorAll<HTMLElement>("button, input, select, [tabindex]:not([tabindex='-1'])")].filter((x) => !x.hasAttribute("disabled"));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="scrim" onmousedown={(e) => e.target === e.currentTarget && onclose()} {onkeydown}>
  <div class="box" bind:this={box} role="dialog" aria-modal="true" aria-label={title} tabindex="-1" style="width:min({width}px, calc(100vw - 32px))">
    <header>
      <h2>{title}</h2>
      <button class="close" onclick={onclose} aria-label="Cerrar"><Icon name="x" size={16} /></button>
    </header>
    <div class="body">{@render children()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </div>
</div>

<style>
  .scrim {
    position: fixed; inset: 0; z-index: 100; background: var(--scrim);
    backdrop-filter: blur(3px); display: grid; place-items: center;
    animation: fade 140ms var(--ease);
  }
  .box {
    background: var(--surface); border: 1px solid var(--border-strong); border-radius: 16px;
    box-shadow: var(--shadow-lg); max-height: calc(100vh - 48px); display: flex; flex-direction: column;
    animation: pop 180ms var(--ease); outline: none;
  }
  header { display: flex; align-items: center; justify-content: space-between; padding: 16px 18px 8px 22px; }
  h2 { margin: 0; font-size: 16px; font-weight: 650; letter-spacing: -0.01em; }
  .close { background: none; border: 0; color: var(--muted); padding: 6px; border-radius: 8px; display: grid; }
  .close:hover { background: var(--surface-3); color: var(--fg); }
  .body { padding: 6px 22px 18px; overflow: auto; }
  footer { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 18px; border-top: 1px solid var(--border); }
  @keyframes fade { from { opacity: 0; } }
  @keyframes pop { from { opacity: 0; transform: translateY(6px) scale(0.98); } }
</style>
