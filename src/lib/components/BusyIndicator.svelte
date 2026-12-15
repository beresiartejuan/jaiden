<script lang="ts">
  import { ui } from "../ui/state.svelte";
</script>

<!-- Opening, saving and exporting. It fades in after a short delay so quick operations don't flash. -->
{#if ui.busy}
  {#if ui.busy.blocking}
    <div class="scrim no-print delayed" aria-busy="true">
      <div class="box" role="status"><span class="spinner lg"></span><span>{ui.busy.label}</span></div>
    </div>
  {:else}
    <div class="pill no-print delayed" role="status"><span class="spinner"></span><span>{ui.busy.label}</span></div>
  {/if}
{/if}

<style>
  .pill {
    position: fixed; top: calc(var(--bar-h) + 10px); left: 50%; transform: translateX(-50%); z-index: 150;
    display: inline-flex; align-items: center; gap: 9px; max-width: calc(100vw - 32px); padding: 7px 14px 7px 12px;
    background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 999px; box-shadow: var(--shadow-lg);
    font-size: 13px; color: var(--fg-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .pill .spinner { color: var(--accent); }
  .scrim { position: fixed; inset: 0; z-index: 150; display: grid; place-items: center; background: var(--scrim); cursor: progress; }
  .box {
    display: flex; align-items: center; gap: 12px; padding: 16px 22px; background: var(--surface); border: 1px solid var(--border-strong);
    border-radius: var(--r-xl); box-shadow: var(--shadow-lg); font-size: 14px; font-weight: 550; color: var(--fg);
  }
  .box .spinner { color: var(--accent); }
  @media print { .scrim, .pill { display: none !important; } }
  :global(:root.printing) .pill { display: none; }
</style>
