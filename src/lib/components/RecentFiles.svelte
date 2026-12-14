<script lang="ts">
  import { pathsExist } from "../api";
  import { fileName, shortDir } from "../sheet/recent";

  let {
    files,
    onopen,
    onclear,
    compact = false,
  }: {
    files: string[];
    /** `missing` = the file no longer exists (the caller removes it from the list and warns). */
    onopen: (path: string, missing: boolean) => void;
    onclear: () => void;
    compact?: boolean;
  } = $props();

  let exists = $state<Record<string, boolean>>({});

  $effect(() => {
    const list = [...files];
    pathsExist(list)
      .then((r) => {
        const next: Record<string, boolean> = {};
        list.forEach((p, i) => (next[p] = r[i] !== false));
        exists = next;
      })
      .catch(() => {});
  });
</script>

<div class="recent" class:compact role="menu" aria-label="Archivos recientes">
  {#if files.length === 0}
    <p class="empty">Aún no hay archivos recientes.</p>
  {:else}
    {#each files as p (p)}
      {@const missing = exists[p] === false}
      <button class="item" class:missing role="menuitem" title={missing ? `${p} (no se encontró)` : p} onclick={() => onopen(p, missing)}>
        <span class="name">{fileName(p)}</span>
        <span class="dir">{missing ? "No se encontró el archivo" : shortDir(p)}</span>
      </button>
    {/each}
    <button class="clear" role="menuitem" onclick={onclear}>Limpiar lista</button>
  {/if}
</div>

<style>
  .recent { display: flex; flex-direction: column; min-width: 280px; max-width: 420px; }
  .empty { margin: 0; padding: 10px 12px; color: var(--muted); font-size: 13px; }
  .item { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; text-align: left; background: none; border: 0; border-radius: 8px; padding: 6px 10px; color: var(--fg); min-width: 0; }
  .item:hover { background: var(--surface-3); }
  .name { font-size: 13.5px; font-weight: 550; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dir { font-size: 11.5px; color: var(--muted); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item.missing .name { color: var(--muted); text-decoration: line-through; }
  .item.missing .dir { font-style: italic; }
  .clear { margin-top: 4px; background: none; border: 0; border-top: 1px solid var(--border); border-radius: 0 0 8px 8px; padding: 8px 10px 4px; text-align: left; color: var(--muted); font-size: 12.5px; }
  .clear:hover { color: var(--danger); }
  .compact .item { padding: 5px 8px; }
</style>
