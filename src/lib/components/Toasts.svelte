<script lang="ts">
  import { toasts, dismissToast } from "../ui/state.svelte";
  import Icon from "./Icon.svelte";
</script>

<div class="stack" aria-live="polite">
  {#each toasts as t (t.id)}
    <div class="toast {t.kind}" role="status">
      <span class="ic"><Icon name={t.kind === "error" ? "alert" : "check"} size={17} /></span>
      <span class="txt">{t.text}</span>
      {#if t.action}
        <button class="act" onclick={() => { const a = t.action; dismissToast(t.id); a?.run(); }}>{t.action.label}</button>
      {/if}
      <button onclick={() => dismissToast(t.id)} aria-label="Cerrar"><Icon name="x" size={14} /></button>
    </div>
  {/each}
</div>

<style>
  .stack { position: fixed; right: 18px; bottom: 18px; z-index: 200; display: flex; flex-direction: column; gap: 8px; align-items: flex-end; }
  .toast {
    display: flex; gap: 10px; align-items: flex-start; max-width: 420px; padding: 10px 10px 10px 14px;
    background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 12px;
    box-shadow: var(--shadow-lg); font-size: 13.5px; animation: in 220ms var(--ease);
  }
  .toast.error .ic { color: var(--danger); }
  .toast.success .ic, .toast.info .ic { color: var(--success); }
  .txt { flex: 1; padding-top: 1px; }
  button { background: none; border: 0; color: var(--muted); padding: 3px; border-radius: 6px; display: grid; }
  button:hover { color: var(--fg); background: var(--surface-3); }
  .ic { display: grid; padding-top: 1px; }
  button.act { color: var(--accent); font-weight: 600; font-size: 13px; padding: 2px 8px; align-self: center; }
  button.act:hover { background: var(--accent-soft); color: var(--accent); }
  @keyframes in { from { opacity: 0; transform: translateY(10px); } }
</style>
