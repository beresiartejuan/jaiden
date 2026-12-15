<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { observeReveal } from './reveal'

const base = '/jaiden'
const items = [
  { t: 'Cálculo simbólico', d: 'Derivadas, integrales, límites, sumatorias, ecuaciones y matrices con Nerdamer. Resultados exactos en LaTeX y su decimal al lado.', l: '/guia/sintaxis', p: 'M5 4h12M5 4l8 8-8 8h12' },
  { t: 'Gráficos 2D y 3D', d: 'Muestreo en Rust con corte limpio en discontinuidades, y superficies 3D que giras con el ratón. Zoom con la rueda y exportación a PNG.', l: '/guia/graficos', p: 'M3 20h18M4 16l5-7 4 4 7-9' },
  { t: 'Integración numérica', d: 'Cuando la integral no tiene forma cerrada, nintegrate usa cuadratura adaptativa, incluso con límites infinitos.', l: '/guia/calculo#integrales-numericas', p: 'M4 17c4 0 4-10 8-10s4 10 8 10M4 20h16' },
  { t: 'Hojas .jaiden', d: 'Archivos compactos (gzip) con texto y cálculo, y un inicio con grupos que no mueven tus archivos. Si los versionas con Git, desactiva la compresión.', l: '/referencia/formato-jaiden', p: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6' },
  { t: 'Markdown y PDF', d: 'Exporta con fórmulas en LaTeX y gráficos como PNG, o genera un PDF listo para compartir. También importa Markdown.', l: '/guia/hojas-y-exportacion', p: 'M12 3v12m0 0l-4-4m4 4l4-4M4 20h16' },
  { t: 'Asistente de IA', d: 'Un chat que lee tu hoja y puede editarla o ejecutarla con permisos que tú controlas. Funciona con OpenRouter, Ollama o cualquier API compatible.', l: '/guia/asistente', p: 'M11 3l1.9 5.6L18.5 10.5l-5.6 1.9L11 18l-1.9-5.6L3.5 10.5l5.6-1.9zM19 15l.7 2.1 2.1.7-2.1.7L19 20.6l-.7-2.1-2.1-.7 2.1-.7z' },
  { t: 'Unidad imaginaria a tu gusto', d: 'Usa i, j o el símbolo que prefieras para √−1. Ideal si vienes de ingeniería eléctrica.', l: '/guia/ajustes#unidad-imaginaria', p: 'M10 4v10a3 3 0 0 1-6 0M14 8h6M17 5v6' },
  { t: 'Límite de memoria', d: 'En Linux ponle un tope de RAM a toda la aplicación con cgroups de systemd y mira el uso en vivo.', l: '/guia/ajustes#limite-de-memoria', p: 'M5 7h14v10H5zM9 7V4M15 7V4M9 20v-3M15 20v-3' },
  { t: 'Código abierto', d: 'Licenciado bajo GPL-3.0-or-later. Léelo, modifícalo y contribuye en GitHub.', l: '/desarrollo/contribuir', p: 'M8 9l-4 3 4 3M16 9l4 3-4 3M13 6l-2 12' },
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
      <p class="eyebrow">Qué incluye</p>
      <h2>Todo lo que necesitas, nada de lo que sobra</h2>
      <p class="sub">Un cuaderno rápido y ligero que arranca al instante y se queda fuera de tu camino.</p>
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
.grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; perspective: 1000px; }
.card { --rx: 0deg; --ry: 0deg; --mx: 50%; --my: 50%; position: relative; display: block; padding: 24px 22px 26px; border-radius: 18px; text-decoration: none; overflow: hidden;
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
@media (max-width: 1040px) { .grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 560px) { .grid { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .card.in { transform: none; } }
</style>
