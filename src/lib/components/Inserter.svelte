<script lang="ts">
  import Icon from "./Icon.svelte";
  let { oninsert, always = false }: { oninsert: (t: "math" | "markdown" | "plot") => void; always?: boolean } = $props();
</script>

<div class="ins" class:always>
  <span class="line"></span>
  <div class="btns">
    <button onclick={() => oninsert("math")}><Icon name="plus" size={13} /> Cálculo</button>
    <button onclick={() => oninsert("markdown")}><Icon name="plus" size={13} /> Texto</button>
    <button onclick={() => oninsert("plot")} title="Gráfico 2D o 3D con un formulario, sin escribir plot(...)"><Icon name="plus" size={13} /> Gráfico</button>
  </div>
  <span class="line"></span>
</div>

<style>
  .ins { height: 22px; display: flex; align-items: center; gap: 10px; opacity: 0; transition: opacity var(--t); }
  .ins:hover, .ins:focus-within, .ins.always { opacity: 1; }
  .ins.always { height: 44px; }
  .line { flex: 1; height: 1px; background: linear-gradient(90deg, transparent, var(--border-strong), transparent); }
  .btns { display: flex; gap: 6px; }
  button { display: inline-flex; align-items: center; gap: 4px; background: var(--surface); border: 1px solid var(--border-strong); color: var(--fg-2); font-size: 12px; font-weight: 550; padding: 2px 10px 2px 7px; border-radius: 999px; transition: all var(--t); }
  button:hover { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
</style>
