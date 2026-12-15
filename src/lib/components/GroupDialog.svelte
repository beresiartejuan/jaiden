<script lang="ts">
  import Modal from "./Modal.svelte";
  import { GROUP_COLORS, MAX_GROUP_NAME, normalizeGroupName, type GroupColor } from "../home/library";

  let {
    title,
    name: initialName = "",
    color: initialColor,
    submitLabel = "Guardar",
    onsubmit,
    onclose,
  }: {
    title: string;
    name?: string;
    color?: GroupColor;
    submitLabel?: string;
    onsubmit: (name: string, color: GroupColor) => void;
    onclose: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let name = $state(initialName);
  // svelte-ignore state_referenced_locally
  let color = $state<GroupColor>(initialColor ?? "blue");
  const valid = $derived(normalizeGroupName(name) !== null);

  function submit(e: Event) {
    e.preventDefault();
    const n = normalizeGroupName(name);
    if (n) onsubmit(n, color);
  }
</script>

<Modal {title} {onclose} width={420}>
  <form onsubmit={submit} id="group-form">
    <label class="lbl" for="group-name">Nombre</label>
    <input id="group-name" data-autofocus bind:value={name} maxlength={MAX_GROUP_NAME} placeholder="Por ejemplo, Álgebra lineal" autocomplete="off" spellcheck="false" />
    <div class="lbl" id="group-color-label">Color</div>
    <div class="swatches" role="radiogroup" aria-labelledby="group-color-label">
      {#each GROUP_COLORS as c (c)}
        <button type="button" class="sw" class:sel={color === c} style="--gc: var(--g-{c})" role="radio" aria-checked={color === c} aria-label={c} title={c} onclick={() => (color = c)}></button>
      {/each}
    </div>
  </form>
  {#snippet footer()}
    <button class="btn" type="button" onclick={onclose}>Cancelar</button>
    <button class="btn primary" type="submit" form="group-form" disabled={!valid}>{submitLabel}</button>
  {/snippet}
</Modal>

<style>
  .lbl { display: block; margin: 12px 0 6px; font-size: 12px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
  input { width: 100%; box-sizing: border-box; background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 9px; padding: 8px 10px; font-size: 14px; color: var(--fg); }
  input:focus { outline: none; border-color: var(--accent); }
  .swatches { display: flex; flex-wrap: wrap; gap: 8px; }
  .sw { width: 26px; height: 26px; border-radius: 50%; border: 2px solid transparent; background: var(--gc); padding: 0; box-shadow: 0 0 0 1px var(--border-strong); }
  .sw.sel { border-color: var(--surface); box-shadow: 0 0 0 2px var(--gc); }
  .sw:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  .btn { border: 1px solid var(--border-strong); background: var(--surface-2); border-radius: 9px; padding: 7px 14px; font-weight: 550; font-size: 13.5px; color: var(--fg); }
  .btn:hover:not(:disabled) { background: var(--surface-3); }
  .btn:disabled { opacity: 0.5; }
  .primary { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .primary:hover:not(:disabled) { background: var(--accent-strong); border-color: var(--accent-strong); }
</style>
