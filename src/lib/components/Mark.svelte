<script lang="ts">
  // Marca de Jaiden (cuervo): el cuerpo hereda `currentColor` y el morado de la marca sale de --jaiden-purple.
  import raw from "../../../branding/jaiden-mark.svg?raw";
  let { size = 18 }: { size?: number } = $props();
  const svg = $derived(raw.replace("<svg ", `<svg height="${size}" aria-hidden="true" `).replace(/ role="img" aria-label="[^"]*"/, ""));
</script>

<span class="mark" aria-hidden="true">{@html svg}</span>

<style>
  .mark { display: inline-flex; line-height: 0; flex: none; }
  .mark :global(svg) { width: auto; }
</style>
