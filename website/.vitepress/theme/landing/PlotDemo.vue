<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { observeReveal } from './reveal'

// Imitación de una celda de gráfico de la app: f(x) = a·sin(b·x) con dos constantes con deslizador.
// Mismos valores por defecto que la app para el rango (−5 a 5, paso 0.1); el eje Y queda fijo.
type Name = 'a' | 'b'
const MIN = -5, MAX = 5, STEP = 0.1
const vals = reactive<Record<Name, number>>({ a: 2, b: 1 })
const playing = ref<Name | null>(null)
const root = ref<HTMLElement | null>(null)
let raf = 0
let off = () => {}

const W = 560, H = 260, X0 = -2 * Math.PI, X1 = 2 * Math.PI, Y0 = -5.5, Y1 = 5.5
const sx = (x: number) => ((x - X0) / (X1 - X0)) * W
const sy = (y: number) => H - ((y - Y0) / (Y1 - Y0)) * H
const path = computed(() => {
  const { a, b } = vals
  let d = ''
  for (let i = 0; i <= 320; i++) {
    const x = X0 + ((X1 - X0) * i) / 320
    d += `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(a * Math.sin(b * x)).toFixed(1)}`
  }
  return d
})
const gridX = [-6, -4, -2, 0, 2, 4, 6]
const gridY = [-4, -2, 0, 2, 4]
const fmt = (v: number) => v.toFixed(1).replace('-', '−')

function set(n: Name, v: number) {
  if (Number.isFinite(v)) vals[n] = Math.min(MAX, Math.max(MIN, Math.round(v / STEP) * STEP))
}
function stop() {
  cancelAnimationFrame(raf)
  playing.value = null
}
// ▶ recorre el rango de ida y vuelta, unos 4 s por recorrido, como en la app.
function toggle(n: Name) {
  if (playing.value === n) return stop()
  stop()
  playing.value = n
  const span = MAX - MIN
  let dir = 1, last = performance.now()
  const tick = (t: number) => {
    let v = vals[n] + (dir * span * (t - last)) / 4000
    last = t
    if (v >= MAX) { v = MAX; dir = -1 }
    if (v <= MIN) { v = MIN; dir = 1 }
    vals[n] = v
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}
const onVisibility = () => { if (document.hidden) stop() }

onMounted(() => {
  if (root.value) off = observeReveal(root.value)
  document.addEventListener('visibilitychange', onVisibility)
})
onBeforeUnmount(() => { stop(); off(); document.removeEventListener('visibilitychange', onVisibility) })
</script>

<template>
  <section id="celda-de-grafico" class="sec" ref="root">
    <div class="split">
      <header class="copy rv">
        <p class="eyebrow">Celda de gráfico</p>
        <h2>Mueve una constante y la curva se redibuja al momento</h2>
        <p class="sub">
          La celda de gráfico es un formulario: escribes las funciones y el rango, eliges el color de cada una, sin escribir <code>plot(...)</code>.
          Si una función usa letras que la hoja no define, como <code>a</code> y <code>b</code> en <code>a*sin(b*x)</code>, cada una recibe su deslizador.
        </p>
        <ul class="facts">
          <li><b>▶</b> anima la constante de un extremo a otro, unos 4 segundos por recorrido.</li>
          <li><b>⚙</b> cambia el mínimo, el máximo y el paso. Por defecto van de −5 a 5, con paso 0,1.</li>
          <li>El eje Y queda fijo mientras arrastras, y al exportar a PDF se anotan los valores usados.</li>
        </ul>
        <p class="more"><a href="/jaiden/guia/graficos">Cómo se usa la celda de gráfico →</a></p>
      </header>

      <figure class="card rv" style="--d: 120ms">
        <div class="head">
          <span class="chip">2D</span>
          <span class="sum">a*sin(b*x) · x de -2pi a 2pi</span>
        </div>
        <div class="plot">
          <div class="legend"><span><i />a·sin(b·x)</span><span class="fixed">Y fijo</span></div>
          <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`Gráfico de ${fmt(vals.a)}·sin(${fmt(vals.b)}·x) entre −2π y 2π`">
            <defs><clipPath id="pd-clip"><rect :width="W" :height="H" /></clipPath></defs>
            <g class="grid">
              <line v-for="g in gridX" :key="'x' + g" :x1="sx(g)" :x2="sx(g)" y1="0" :y2="H" />
              <line v-for="g in gridY" :key="'y' + g" x1="0" :x2="W" :y1="sy(g)" :y2="sy(g)" />
            </g>
            <g class="axis"><line x1="0" :x2="W" :y1="sy(0)" :y2="sy(0)" /><line :x1="sx(0)" :x2="sx(0)" y1="0" :y2="H" /></g>
            <path class="curve" :d="path" clip-path="url(#pd-clip)" />
          </svg>
        </div>
        <div class="params">
          <div v-for="n in (['a', 'b'] as Name[])" :key="n" class="param">
            <label :for="'pd-' + n" class="nm">{{ n }}</label>
            <input :id="'pd-' + n" type="range" :min="MIN" :max="MAX" :step="STEP" :value="vals[n]"
                   @input="set(n, +($event.target as HTMLInputElement).value)" @pointerdown="stop" />
            <output :for="'pd-' + n" class="val">{{ fmt(vals[n]) }}</output>
            <button type="button" class="play" :aria-pressed="playing === n" :aria-label="(playing === n ? 'Detener ' : 'Animar ') + n" @click="toggle(n)">
              <svg v-if="playing !== n" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
              <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>
            </button>
          </div>
        </div>
        <figcaption>Simulación en la web. En Jaiden, Rust vuelve a muestrear el gráfico con cada movimiento.</figcaption>
      </figure>
    </div>
  </section>
</template>

<style scoped>
.split { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 56px; align-items: center; }
.copy h2 { margin-top: 10px; }
.copy .sub { margin: 16px 0 0; }
.facts { margin: 22px 0 0; padding: 0; list-style: none; display: grid; gap: 10px; }
.facts li { position: relative; padding-left: 18px; font-size: 15px; line-height: 1.6; color: var(--vp-c-text-2); }
.facts li::before { content: ''; position: absolute; left: 0; top: .7em; width: 6px; height: 6px; border-radius: 50%; background: var(--vp-c-brand-1); }
.facts b { font-weight: 600; color: var(--vp-c-text-1); }
.more { margin: 24px 0 0; }
.more a { color: var(--vp-c-brand-1); font-weight: 600; text-decoration: none; }
.more a:hover { text-decoration: underline; }

.card { margin: 0; border-radius: 16px; overflow: hidden; background: var(--jd-glass-strong); border: 1px solid var(--jd-glass-border);
  box-shadow: 0 30px 80px -24px var(--jd-glow); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); }
.head { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--jd-glass-border); min-width: 0; }
.chip { flex: none; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }
.sum { font-family: var(--vp-font-family-mono); font-size: 13px; color: var(--vp-c-text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plot { padding: 12px 16px 4px; }
.legend { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 12.5px; color: var(--vp-c-text-2); }
.legend i { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 7px; background: var(--jd-curve-2); vertical-align: middle; }
.fixed { font-size: 11.5px; padding: 2px 8px; border-radius: 6px; color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }
svg { display: block; width: 100%; height: auto; border-radius: 10px; background: var(--jd-surface); border: 1px solid var(--jd-glass-border); }
.grid line { stroke: var(--jd-plot-grid); stroke-width: 1; }
.axis line { stroke: var(--jd-plot-axis); stroke-width: 1.2; }
.curve { fill: none; stroke: var(--jd-curve-2); stroke-width: 2.4; stroke-linejoin: round; }
.params { display: grid; gap: 6px; padding: 10px 16px 6px; }
.param { display: grid; grid-template-columns: 22px minmax(0, 1fr) 46px 32px; align-items: center; gap: 12px; }
.nm { font-family: var(--vp-font-family-mono); font-size: 15px; font-weight: 600; color: var(--vp-c-text-1); text-align: center; }
input[type='range'] { width: 100%; accent-color: var(--vp-c-brand-1); }
.val { font-family: var(--vp-font-family-mono); font-size: 13px; text-align: right; color: var(--vp-c-text-1); }
.play { all: unset; cursor: pointer; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 8px; color: var(--vp-c-text-2); border: 1px solid var(--jd-glass-border); }
.play:hover, .play[aria-pressed='true'] { color: var(--vp-c-brand-1); border-color: var(--vp-c-brand-1); }
.play:focus-visible { outline: 2px solid var(--jd-c2); outline-offset: 2px; }
figcaption { padding: 8px 16px 14px; font-size: 12.5px; color: var(--vp-c-text-3); }
@media (max-width: 900px) { .split { grid-template-columns: 1fr; gap: 36px; } }
@media (max-width: 480px) { .plot, .params, .head { padding-left: 12px; padding-right: 12px; } .param { gap: 8px; } }
</style>
