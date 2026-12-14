<script lang="ts">
  import { renderLatex } from "../ui/katex";
  let { tex, display = false }: { tex: string; display?: boolean } = $props();
  const html = $derived(renderLatex(tex, display));
</script>

{#if display}
  <div class="latex display">{@html html}</div>
{:else}
  <span class="latex">{@html html}</span>
{/if}

<style>
  .display { overflow-x: auto; overflow-y: hidden; padding: 2px 0; }
  .display :global(.katex-display) { margin: 0; text-align: left; }
  .display :global(.katex-display > .katex) { text-align: left; }
</style>
