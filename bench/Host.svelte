<script lang="ts">
  import Cell from "../src/lib/components/Cell.svelte";
  let { cells }: { cells: any[] } = $props();
</script>
<div style="padding:20px;display:flex;flex-direction:column;gap:10px">
{#each cells as c (c.cell.id)}
  <Cell cell={c.cell} first={false} last={false} output={c.output} stale={false} running={false} execNum={1} autoRun={false}
    completions={() => []} onchange={() => {}} onrun={() => {}} onmove={() => {}} ontoggle={() => {}} ondup={() => {}} ondelete={() => {}} onnext={() => {}} />
{/each}
</div>
