<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { observeReveal } from './reveal'

const base = '/jaiden'
// Funciones que no tienen sección propia en la portada; el asistente y la celda de gráfico sí la tienen.
const items = [
  { t: 'Cálculo simbólico', d: 'diff, integrate, limit, sum, solve, matrices y números complejos con Nerdamer. El resultado sale exacto, en LaTeX.', l: '/guia/calculo', p: 'M5 4h12M5 4l8 8-8 8h12' },
  { t: 'Gráficos 2D y 3D', d: 'Rust muestrea las curvas y las corta en las discontinuidades. Las superficies 3D giran con el ratón, la rueda hace zoom y cualquier gráfico se guarda como PNG.', l: '/guia/graficos', p: 'M3 20h18M4 16l5-7 4 4 7-9' },
  { t: 'Integrales numéricas', d: 'Cuando una integral no tiene forma cerrada, nintegrate(expr, x, a, b) la aproxima con cuadratura adaptativa, también con límites inf.', l: '/guia/calculo', p: 'M4 17c4 0 4-10 8-10s4 10 8 10M4 20h16' },
  { t: 'Celdas aisladas', d: 'Una celda aislada corre en un contexto en blanco: no ve ni cambia las variables del resto de la hoja.', l: '/guia/celdas', p: 'M4 4h7v7H4zM13 13h7v7h-7zM13 4h7v7h-7z' },
  { t: 'Pantalla de inicio', d: 'Hojas recientes y fijadas, un buscador y grupos que ordenan tus hojas sin mover los archivos de su carpeta.', l: '/guia/inicio', p: 'M3 11l9-7 9 7M5 10v10h14V10' },
  { t: 'Markdown y PDF', d: 'Exporta a Markdown con las fórmulas en LaTeX y los gráficos como PNG, o a PDF con el tema claro u oscuro. También abre archivos Markdown.', l: '/guia/hojas-y-exportacion', p: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6' },
  { t: 'Actualizaciones', d: 'El AppImage se actualiza desde la app y comprueba la firma antes de instalar. Con el repositorio APT, las versiones nuevas llegan con apt upgrade.', l: '/guia/descargar', p: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5' },
  { t: 'Límite de memoria', d: 'Jaiden se pone un tope de RAM (1 GB por defecto) y muestra el uso en vivo en Ajustes.' /* WINDOWS-PENDIENTE: asume que el límite existe en Windows; si se oculta, volver a «En Linux, …» */, l: '/guia/ajustes', p: 'M5 7h14v10H5zM9 7V4M15 7V4M9 20v-3M15 20v-3' },
]
const root = ref<HTMLElement | null>(null)
let off = () => {}
onMounted(() => { if (root.value) off = observeReveal(root.value) })
onBeforeUnmount(() => off())

function move(e: PointerEvent) {
  if (e.pointerType === 'touch') return
  const el = e.currentTarget as HTMLElement
  const r = el.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
  el.style.setProperty('--rx', `${((0.5 - y) * 8).toFixed(2)}deg`)
  el.style.setProperty('--ry', `${((x - 0.5) * 10).toFixed(2)}deg`)
  el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`)
  el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`)
}
function leave(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg')
}
</script>

<template>
  <section id="funciones" class="sec" ref="root">
    <header class="head rv">
      <h2>Del cálculo simbólico al PDF, en la misma aplicación</h2>
    </header>
    <div class="grid">
      <a v-for="(it, i) in items" :key="it.t" class="card rv" :style="{ '--d': (i % 4) * 90 + 'ms' }"
         :href="base + it.l" @pointermove="move" @pointerleave="leave">
        <span class="shine" aria-hidden="true" />
        <span class="ico" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path :d="it.p" /></svg>
        </span>
        <h3>{{ it.t }}</h3>
        <p>{{ it.d }}</p>
      </a>
    </div>
  </section>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; perspective: 1000px; }
.card { --rx: 0deg; --ry: 0deg; --mx: 50%; --my: 50%; position: relative; display: block; padding: 22px 20px 24px; border-radius: 18px; text-decoration: none; overflow: hidden;
  background: var(--jd-glass); border: 1px solid var(--jd-glass-border); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  transform-style: preserve-3d; }
.card.in { transform: rotateX(var(--rx)) rotateY(var(--ry)); transition: transform .25s ease-out, opacity .7s var(--d,0ms), border-color .2s, box-shadow .3s; }
.card:hover { border-color: var(--jd-c2); box-shadow: 0 18px 50px -18px var(--jd-glow); }
.shine { position: absolute; inset: 0; opacity: 0; transition: opacity .3s; pointer-events: none;
  background: radial-gradient(240px circle at var(--mx) var(--my), color-mix(in srgb, var(--jd-c2) 22%, transparent), transparent 70%); }
.card:hover .shine { opacity: 1; }
.ico { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; color: #fff; background: linear-gradient(135deg, var(--jd-c1), var(--jd-c2) 60%, var(--jd-c3)); box-shadow: 0 8px 20px -8px var(--jd-glow); }
h3 { margin: 18px 0 8px; font-size: 17px; font-weight: 700; letter-spacing: -0.01em; color: var(--vp-c-text-1); }
p { margin: 0; font-size: 14.5px; line-height: 1.6; color: var(--vp-c-text-2); }
@media (max-width: 1040px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 560px) { .grid { grid-template-columns: 1fr; } .card { padding: 18px 16px 20px; } }
@media (prefers-reduced-motion: reduce) { .card.in { transform: none; } }
</style>
