<script lang="ts">
  import type { RecoveryEntry } from "../api";
  import { timeAgo } from "../sheet/recent";
  import Modal from "./Modal.svelte";

  let {
    entries,
    onrecover,
    ondiscard,
    ondiscardall,
    onclose,
  }: {
    entries: RecoveryEntry[];
    onrecover: (e: RecoveryEntry) => void;
    ondiscard: (e: RecoveryEntry) => void;
    ondiscardall: () => void;
    /** Escape / X: decide later (the snapshots stay on disk). */
    onclose: () => void;
  } = $props();

  const name = (e: RecoveryEntry) => e.title.trim() || "Sin título";
</script>

<Modal title="Jaiden se cerró inesperadamente" {onclose} width={480}>
  {#if entries.length === 1}
    {@const e = entries[0]}
    <p>¿Recuperar la hoja «{name(e)}» ({timeAgo(e.savedAt)})?</p>
    {#if e.path}<p class="path">Archivo original: {e.path}</p>{/if}
  {:else}
    <p>Hay {entries.length} hojas sin guardar de sesiones anteriores. ¿Cuál quieres recuperar?</p>
    <ul>
      {#each entries as e (e.sessionId)}
        <li>
          <span class="info">
            <span class="name">«{name(e)}»</span>
            <span class="meta">{timeAgo(e.savedAt)}{e.path ? ` · ${e.path}` : ""}</span>
          </span>
          <button class="btn" onclick={() => ondiscard(e)}>Descartar</button>
          <button class="btn primary" onclick={() => onrecover(e)}>Recuperar</button>
        </li>
      {/each}
    </ul>
  {/if}
  <p class="hint">La hoja recuperada se abre con cambios sin guardar{entries.length === 1 ? " y conserva su archivo original" : ""}.</p>
  {#snippet footer()}
    {#if entries.length === 1}
      <button class="btn" onclick={ondiscardall}>Descartar</button>
      <button class="btn primary" data-autofocus onclick={() => onrecover(entries[0])}>Recuperar</button>
    {:else}
      <button class="btn" onclick={onclose}>Decidir luego</button>
      <button class="btn" onclick={ondiscardall}>Descartar todas</button>
    {/if}
  {/snippet}
</Modal>

<style>
  p { margin: 4px 0 0; color: var(--fg-2); }
  .path, .hint { font-size: 12.5px; color: var(--muted); overflow-wrap: anywhere; }
  .hint { margin-top: 10px; }
  ul { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  li { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-2); }
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta { font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .btn { border: 1px solid var(--border-strong); background: var(--surface-2); border-radius: 9px; padding: 6px 12px; font-weight: 550; font-size: 13px; transition: background var(--t); }
  .btn:hover { background: var(--surface-3); }
  .primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .primary:hover { background: var(--accent-strong); border-color: var(--accent-strong); }
</style>
