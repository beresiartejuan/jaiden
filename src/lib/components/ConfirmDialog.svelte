<script lang="ts">
  import { onMount } from "svelte";
  import Modal from "./Modal.svelte";
  let {
    title,
    message,
    onchoose,
  }: {
    title: string;
    message: string;
    /** "save" = Guardar, "discard" = No guardar, "cancel" = Cancelar (also Escape and the close X). */
    onchoose: (choice: "save" | "discard" | "cancel") => void;
  } = $props();

  // Enter activates "Guardar" when no control has focus.
  onMount(() => {
    const onkey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("button, input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      onchoose("save");
    };
    window.addEventListener("keydown", onkey);
    return () => window.removeEventListener("keydown", onkey);
  });
</script>

<Modal {title} onclose={() => onchoose("cancel")} width={440}>
  <p>{message}</p>
  {#snippet footer()}
    <button class="btn" onclick={() => onchoose("cancel")}>Cancelar</button>
    <button class="btn" onclick={() => onchoose("discard")}>No guardar</button>
    <button class="btn primary" data-autofocus onclick={() => onchoose("save")}>Guardar</button>
  {/snippet}
</Modal>

<style>
  p { margin: 4px 0 0; color: var(--fg-2); }
  .btn { border: 1px solid var(--border-strong); background: var(--surface-2); border-radius: 9px; padding: 7px 14px; font-weight: 550; font-size: 13.5px; transition: background var(--t); }
  .btn:hover { background: var(--surface-3); }
  .primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .primary:hover { background: var(--accent-strong); border-color: var(--accent-strong); }
</style>
