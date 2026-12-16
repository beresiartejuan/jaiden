<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { observeReveal } from './reveal'
const nodes = [
  { t: 'Interfaz Svelte', s: 'Celdas, editor y vista previa' },
  { t: 'Nerdamer', s: 'Álgebra simbólica en JS' },
  { t: 'Rust', s: 'Muestreo e integración numérica' },
  { t: 'Canvas', s: 'Dibujo de curvas y superficies' },
]
const root = ref<HTMLElement | null>(null)
let off = () => {}
onMounted(() => { if (root.value) off = observeReveal(root.value) })
onBeforeUnmount(() => off())
</script>

<template>
  <section class="sec" ref="root">
    <header class="head rv">
      <h2>Nerdamer calcula, Rust dibuja</h2>
      <p class="sub">La interfaz es Svelte dentro de una ventana de Tauri. El álgebra exacta corre en JavaScript con Nerdamer; el muestreo de los gráficos y las integrales numéricas, en Rust.</p>
    </header>
    <ol class="flow rv">
      <template v-for="(n, i) in nodes" :key="n.t">
        <li class="node"><span class="num">{{ i + 1 }}</span><strong>{{ n.t }}</strong><small>{{ n.s }}</small></li>
        <li v-if="i < nodes.length - 1" class="link" aria-hidden="true">
          <svg viewBox="0 0 100 12" preserveAspectRatio="none"><line x1="0" y1="6" x2="100" y2="6" /></svg>
        </li>
      </template>
    </ol>
    <p class="more rv"><a href="/jaiden/desarrollo/arquitectura">Leer la arquitectura completa →</a></p>
  </section>
</template>

<style scoped>
.flow { list-style: none; margin: 0; padding: 0; display: flex; align-items: stretch; }
.node { flex: 0 1 210px; min-width: 0; display: flex; flex-direction: column; gap: 4px; padding: 20px; border-radius: 16px; background: var(--jd-glass); border: 1px solid var(--jd-glass-border); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.num { width: 26px; height: 26px; display: grid; place-items: center; border-radius: 50%; font-size: 12px; font-weight: 700; color: #fff; background: linear-gradient(135deg, var(--jd-btn-1), var(--jd-btn-2)); margin-bottom: 8px; }
strong { font-size: 16px; color: var(--vp-c-text-1); }
small { font-size: 13px; line-height: 1.45; color: var(--vp-c-text-2); }
.link { flex: 1 1 0; min-width: 28px; display: flex; align-items: center; }
.link svg { width: 100%; height: 12px; overflow: visible; }
.link line { stroke: var(--jd-c2); stroke-width: 2; stroke-dasharray: 6 8; stroke-linecap: round; vector-effect: non-scaling-stroke; animation: dash 1.1s linear infinite; }
@keyframes dash { to { stroke-dashoffset: -14; } }
.more { text-align: center; margin: 32px 0 0; }
.more a { color: var(--vp-c-brand-1); font-weight: 600; text-decoration: none; }
.more a:hover { text-decoration: underline; }
@media (max-width: 860px) {
  .flow { flex-direction: column; align-items: center; }
  .node { flex: none; width: 100%; max-width: 360px; }
  .link { flex: 0 0 40px; height: 40px; justify-content: center; }
  .link svg { width: 40px; flex: none; transform: rotate(90deg); }
}
@media (prefers-reduced-motion: reduce) { .link line { animation: none; } }
</style>
