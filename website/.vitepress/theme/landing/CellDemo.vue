<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { observeReveal } from './reveal'

const LINES = ['f(x) = x^3 - 3*x', 'diff(f(x), x)', 'plot(f(x), diff(f(x), x), x, -3, 3)']
const typed = ref(['', '', ''])
const stage = ref(0) // 0 nada · 1 resultado f · 2 resultado derivada · 3 gráfico
const active = ref(-1)
const done = ref(false)
const root = ref<HTMLElement | null>(null)
let timers: number[] = []
let io: IntersectionObserver | null = null
let offReveal = () => {}
let started = false

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
function hl(s: string) {
  const re = /(\b(?:diff|plot)\b(?=\())|(\bf\b(?=\())|(\d+(?:\.\d+)?)|([\^*=-])/g
  let out = '', last = 0, m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    out += esc(s.slice(last, m.index))
    const cls = m[1] ? 'k' : m[2] ? 'd' : m[3] ? 'n' : 'o'
    out += `<i class="${cls}">${esc(m[0])}</i>`
    last = m.index + m[0].length
  }
  return out + esc(s.slice(last))
}
const html = computed(() => typed.value.map(hl))

const wait = (ms: number) => new Promise<void>((r) => timers.push(window.setTimeout(r, ms)))
async function run() {
  if (started) return
  started = true
  for (let i = 0; i < LINES.length; i++) {
    active.value = i
    for (let c = 1; c <= LINES[i].length; c++) {
      typed.value[i] = LINES[i].slice(0, c)
      await wait(34 + Math.random() * 40)
    }
    await wait(300)
    stage.value = i + 1
    await wait(i === 2 ? 0 : 700)
  }
  active.value = -1
  done.value = true
}
function showAll() {
  typed.value = [...LINES]; stage.value = 3; done.value = true; started = true
}
function replay() {
  timers.forEach(clearTimeout); timers = []
  typed.value = ['', '', '']; stage.value = 0; done.value = false; started = false
  run()
}

// Gráfico: x en [-3,3], y recortado
const W = 520, H = 250, X0 = -3, X1 = 3, Y0 = -6, Y1 = 14
const sx = (x: number) => ((x - X0) / (X1 - X0)) * W
const sy = (y: number) => H - ((y - Y0) / (Y1 - Y0)) * H
function path(f: (x: number) => number) {
  let d = ''
  for (let i = 0; i <= 120; i++) { const x = X0 + ((X1 - X0) * i) / 120; d += `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(f(x)).toFixed(1)}` }
  return d
}
const p1 = path((x) => x ** 3 - 3 * x)
const p2 = path((x) => 3 * x ** 2 - 3)
const gridX = [-3, -2, -1, 0, 1, 2, 3]
const gridY = [-4, 0, 4, 8, 12]

onMounted(() => {
  if (!root.value) return
  offReveal = observeReveal(root.value)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { showAll(); return }
  io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { run(); io?.disconnect() } }, { threshold: 0.35 })
  io.observe(root.value)
})
onBeforeUnmount(() => { timers.forEach(clearTimeout); io?.disconnect(); offReveal() })
</script>

<template>
  <section id="asi-se-ve" class="sec" ref="root">
    <header class="head rv">
      <p class="eyebrow">Así se ve</p>
      <h2>Escribes. Jaiden resuelve y dibuja.</h2>
      <p class="sub">Cada celda es una línea de pensamiento: resultados exactos en LaTeX, aproximación decimal y gráficos al instante.</p>
    </header>

    <div class="window rv">
      <div class="bar">
        <span class="lights"><i /><i /><i /></span>
        <span class="title">hoja-1.jaiden</span>
        <button class="replay" type="button" :disabled="!done" @click="replay" aria-label="Repetir animación">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" /></svg>
        </button>
      </div>
      <div class="cell">
        <div class="code" aria-label="Código de la celda">
          <div v-for="(l, i) in html" :key="i" class="ln" :class="{ cur: active === i }">
            <span class="no">{{ i + 1 }}</span>
            <code v-html="l || '&nbsp;'" /><span v-if="active === i" class="caret" />
          </div>
        </div>
        <div class="out">
          <div class="res" :class="{ show: stage >= 1 }"><slot name="def" /></div>
          <div class="res" :class="{ show: stage >= 2 }"><slot name="diff" /><span class="pill">3·x² − 3</span></div>
          <div class="plot" :class="{ show: stage >= 3 }">
            <svg :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="Gráfico de f(x) = x³ − 3x y de su derivada entre −3 y 3">
              <defs><clipPath id="cd-clip"><rect :width="W" :height="H" /></clipPath></defs>
              <g class="grid">
                <line v-for="g in gridX" :key="'x' + g" :x1="sx(g)" :x2="sx(g)" y1="0" :y2="H" />
                <line v-for="g in gridY" :key="'y' + g" x1="0" :x2="W" :y1="sy(g)" :y2="sy(g)" />
              </g>
              <g class="axis"><line x1="0" :x2="W" :y1="sy(0)" :y2="sy(0)" /><line :x1="sx(0)" :x2="sx(0)" y1="0" :y2="H" /></g>
              <g clip-path="url(#cd-clip)" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <path class="c c1" :d="p1" pathLength="1" />
                <path class="c c2" :d="p2" pathLength="1" />
              </g>
            </svg>
            <div class="legend"><span><i class="s1" />f(x)</span><span><i class="s2" />f′(x)</span></div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.window { max-width: 860px; margin: 0 auto; border-radius: 16px; overflow: hidden; background: var(--jd-glass-strong); border: 1px solid var(--jd-glass-border);
  box-shadow: 0 30px 80px -20px var(--jd-glow), 0 1px 0 rgba(255,255,255,.04) inset; backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); }
.bar { display: flex; align-items: center; gap: 12px; padding: 11px 14px; border-bottom: 1px solid var(--jd-glass-border); }
.lights { display: flex; gap: 6px; } .lights i { width: 11px; height: 11px; border-radius: 50%; background: var(--vp-c-text-3); opacity: .45; }
.lights i:nth-child(1) { background: #f27b8a; opacity: .8; } .lights i:nth-child(2) { background: #f2c76d; opacity: .8; } .lights i:nth-child(3) { background: #6fd3a5; opacity: .8; }
.title { flex: 1; text-align: center; font-size: 12.5px; color: var(--vp-c-text-3); font-family: var(--vp-font-family-mono); }
.replay { all: unset; cursor: pointer; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; color: var(--vp-c-text-3); transition: color .2s, background .2s, opacity .2s; }
.replay:hover:not(:disabled) { color: var(--vp-c-text-1); background: var(--vp-c-brand-soft); } .replay:disabled { opacity: .3; cursor: default; }
.replay:focus-visible { outline: 2px solid var(--jd-c2); }
.cell { padding: 8px 0 20px; }
.code { padding: 14px 20px; min-height: 108px; font-family: var(--vp-font-family-mono); font-size: 14.5px; line-height: 1.9; overflow-x: auto; }
.ln { display: flex; gap: 16px; white-space: pre; min-height: 27px; }
.no { width: 14px; text-align: right; color: var(--vp-c-text-3); opacity: .6; user-select: none; }
code { background: none !important; padding: 0 !important; color: var(--vp-c-text-1); font-size: inherit; }
code :deep(.k) { font-style: normal; color: var(--jd-kw); } code :deep(.d) { font-style: normal; color: var(--jd-def); }
code :deep(.n) { font-style: normal; color: var(--jd-num); } code :deep(.o) { font-style: normal; color: var(--jd-op); }
.caret { width: 8px; height: 1.15em; margin: 4px 0 0 2px; background: var(--jd-c2); animation: blink 1s steps(2) infinite; }
@keyframes blink { 50% { opacity: 0; } }
.out { padding: 0 20px; border-top: 1px dashed var(--jd-glass-border); margin-top: 4px; min-height: 40px; }
.res { display: flex; align-items: center; flex-wrap: wrap; gap: 14px; max-height: 0; opacity: 0; overflow: hidden; transform: translateY(8px); transition: opacity .6s, transform .6s, max-height .6s; }
.res.show { max-height: 120px; opacity: 1; transform: none; }
.res :deep(p) { margin: 8px 0; } .res :deep(mjx-container) { margin: 8px 0 !important; font-size: 112%; }
.pill { font-family: var(--vp-font-family-mono); font-size: 12.5px; padding: 2px 10px; border-radius: 999px; background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1); }
.plot { max-height: 0; opacity: 0; overflow: hidden; transition: opacity .6s, max-height .8s; }
.plot.show { max-height: 340px; opacity: 1; margin-top: 14px; }
.plot svg { display: block; width: 100%; height: auto; border-radius: 10px; background: var(--jd-surface); border: 1px solid var(--jd-glass-border); }
.grid line { stroke: var(--jd-plot-grid); stroke-width: 1; } .axis line { stroke: var(--jd-plot-axis); stroke-width: 1.2; }
.c { stroke-dasharray: 1; stroke-dashoffset: 1; }
.c1 { stroke: var(--jd-curve-1); } .c2 { stroke: var(--jd-curve-2); }
.plot.show .c { animation: draw 2.2s cubic-bezier(.4,.1,.2,1) forwards; } .plot.show .c2 { animation-delay: .45s; }
@keyframes draw { to { stroke-dashoffset: 0; } }
.legend { display: flex; gap: 18px; justify-content: center; margin-top: 10px; font-size: 12.5px; color: var(--vp-c-text-2); font-family: var(--vp-font-family-mono); }
.legend i { display: inline-block; width: 16px; height: 3px; border-radius: 2px; margin-right: 7px; vertical-align: middle; } .s1 { background: var(--jd-curve-1); } .s2 { background: var(--jd-curve-2); }
@media (max-width: 560px) { .code { font-size: 12.5px; padding: 12px 14px; } .out { padding: 0 14px; } .ln { gap: 10px; } }
@media (prefers-reduced-motion: reduce) { .res, .plot, .c { transition: none; animation: none !important; } .c { stroke-dashoffset: 0; } .caret { animation: none; } }
</style>
