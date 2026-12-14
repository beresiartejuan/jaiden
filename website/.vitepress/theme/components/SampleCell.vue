<script setup lang="ts">
// Muestra una celda de cálculo de ejemplo: el código arriba y el resultado (slot) abajo.
defineProps<{ code: string; decimal?: string }>()
</script>

<template>
  <div class="sample">
    <div class="src">
      <span class="gutter">[1]</span>
      <pre><code>{{ code }}</code></pre>
    </div>
    <div class="out">
      <div class="res"><slot /></div>
      <span v-if="decimal" class="pill">≈ {{ decimal }}</span>
    </div>
  </div>
</template>

<style scoped>
.sample { margin: 18px 0; border: 1px solid var(--vp-c-divider); border-radius: 12px; overflow: hidden; background: var(--vp-c-bg-soft); }
.src { display: flex; gap: 12px; padding: 12px 16px; align-items: baseline; }
.gutter { font-family: var(--vp-font-family-mono); font-size: 12px; color: var(--vp-c-text-3); user-select: none; }
pre { margin: 0; overflow-x: auto; }
code { font-family: var(--vp-font-family-mono); font-size: 13.5px; white-space: pre; color: var(--vp-c-text-1); background: none !important; padding: 0 !important; }
.out { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 4px 16px 8px; border-top: 1px solid var(--vp-c-divider); background: var(--vp-c-bg); }
.res { min-width: 0; flex: 0 1 auto; }
.res :deep(p) { margin: 8px 0; }
.res :deep(mjx-container) { margin: 6px 0 !important; }
.pill { font-family: var(--vp-font-family-mono); font-size: 12.5px; padding: 1px 10px; border-radius: 999px; background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1); white-space: nowrap; }
</style>
