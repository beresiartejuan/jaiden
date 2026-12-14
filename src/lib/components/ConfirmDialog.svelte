<script lang="ts">
  import { onMount } from "svelte";
  import Modal from "./Modal.svelte";
  let {
    message,
    onresult,
    title = "Cambios sin guardar",
    confirmLabel = "Descartar cambios",
    cancelLabel = "Cancelar",
    altLabel,
    onalt,
  }: {
    message: string;
    /** true = confirm action; false = cancel (button, Escape or close X). */
    onresult: (ok: boolean) => void;
    title?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    /** Optional third action (e.g. "No guardar"). When set, confirm becomes a non-destructive primary button. */
    altLabel?: string;
    onalt?: () => void;
  } = $props();

  // Three-way mode only: Enter activates the primary action when no control has focus.
  onMount(() => {
    if (!altLabel) return;
    const onkey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("button, input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      onresult(true);
    };
    window.addEventListener("keydown", onkey);
    return () => window.removeEventListener("keydown", onkey);
  });
</script>

<Modal {title} onclose={() => onresult(false)} width={440}>
  <p>{message}</p>
  {#snippet footer()}
    <button class="btn" data-autofocus={altLabel ? undefined : true} onclick={() => onresult(false)}>{cancelLabel}</button>
    {#if altLabel}
      <button class="btn" onclick={() => onalt?.()}>{altLabel}</button>
      <button class="btn primary" data-autofocus onclick={() => onresult(true)}>{confirmLabel}</button>
    {:else}
      <button class="btn danger" onclick={() => onresult(true)}>{confirmLabel}</button>
    {/if}
  {/snippet}
</Modal>

<style>
  p { margin: 4px 0 0; color: var(--fg-2); }
  .btn { border: 1px solid var(--border-strong); background: var(--surface-2); border-radius: 9px; padding: 7px 14px; font-weight: 550; font-size: 13.5px; transition: background var(--t); }
  .btn:hover { background: var(--surface-3); }
  .danger { background: var(--danger); border-color: var(--danger); color: #fff; }
  .danger:hover { background: var(--danger); filter: brightness(1.1); }
  .primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .primary:hover { background: var(--accent-strong); border-color: var(--accent-strong); }
</style>
